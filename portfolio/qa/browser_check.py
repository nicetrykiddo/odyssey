#!/usr/bin/env python3
"""Exercise the Odyssey portfolio in Chromium without a frontend server.

Install Playwright and Chromium, then from the repository root run:
  python portfolio/qa/browser_check.py --shots /tmp/odyssey-film-shots
Use --executable to select a system Chromium; --axe runs optional WCAG audits.
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from threading import Thread
from urllib.parse import urljoin

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
STAGES = ('moth', 'boundary', 'checkpoint', 'arena', 'signature')
CASES = (('research/gitea.html', 'gitea'), ('projects/contextforge.html', 'contextforge'))
WIDTHS = (320, 360, 390, 600, 768, 900, 1024, 1280, 1440, 1920)
CVE_NAMES = ('CVE-2026-148502', 'CVE-2026-117646', 'CVE-2026-109354')
CANVAS = '#film-canvas'

# A downsized capture makes the assertion independent of canvas DPR. Reading
# pixels rather than only a JS stage flag detects an empty/static renderer.
SAMPLE = """canvas => {
  const copy = document.createElement('canvas');
  copy.width = 144; copy.height = 96;
  const ctx = copy.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
  const rgba = ctx.getImageData(0,0,copy.width,copy.height).data;
  const strength = [];
  for (let i = 0; i < rgba.length; i += 4) {
    strength.push(Math.round(Math.max(rgba[i],rgba[i+1],rgba[i+2])*rgba[i+3]/255));
  }
  return strength;
}"""


class QuietHandler(SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionResetError, BrokenPipeError):
            pass

    def log_message(self, *args):
        pass


@contextmanager
def serve(url):
    if url:
        yield url
        return
    handler = partial(QuietHandler, directory=str(ROOT.parent))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/{ROOT.name}/index.html'
        finally:
            server.shutdown()
            thread.join()


def launch(playwright, executable):
    if executable:
        return playwright.chromium.launch(headless=True, executable_path=str(executable.resolve()))
    try:
        return playwright.chromium.launch(headless=True)
    except Error:
        for name in ('chromium', 'chromium-browser', 'google-chrome'):
            binary = shutil.which(name)
            if binary:
                return playwright.chromium.launch(headless=True, executable_path=binary)
        raise


def settled(page):
    page.evaluate('document.fonts.ready.then(() => true)')
    page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')


def visual_delta(a, b):
    return sum(abs(x-y) >= 12 for x, y in zip(a,b))


def no_overflow(page, report):
    b = page.evaluate("""() => {
      const w=document.documentElement.clientWidth;
      return {w,sw:document.documentElement.scrollWidth, out:
        [...document.querySelectorAll('header *, main *')].filter(e=>{
          const b=e.getBoundingClientRect();
          return b.width&&b.height&&(b.right>w+1||b.left < -1)
        }).slice(0,5).map(e=>e.localName+'.'+String(e.className))}
    }""")
    assert b['sw'] <= b['w'] + 1, (report, b)


class Suite:
    def __init__(self, browser, url, args):
        self.browser, self.url, self.args = browser, url, args
        self.issues, self.failures = set(), []

    def group(self, label, action):
        try:
            action()
        except (AssertionError, Error) as exc:
            self.failures.append(label)
            print(f'FAIL {label}\n  {exc}', flush=True)
        else:
            print(f'PASS {label}', flush=True)

    @contextmanager
    def page(self, *, width=1440, height=900, allowed=(), **opts):
        ctx = self.browser.new_context(viewport={'width': width, 'height': height}, **opts)
        page = ctx.new_page()
        page.set_default_timeout(5500)

        def ignore(url):
            return any(url.endswith(suffix) for suffix in allowed)

        page.on('pageerror', lambda err: self.issues.add(f'JavaScript: {err}'))
        page.on('console', lambda msg: self.issues.add(f'Console: {msg.text}')
                if msg.type == 'error' and not allowed else None)
        page.on('response', lambda r: self.issues.add(f'HTTP {r.status}: {r.url}')
                if r.status >= 400 and not ignore(r.url) else None)
        page.on('requestfailed', lambda req: self.issues.add(f'{req.failure}: {req.url}')
                if req.failure != 'net::ERR_ABORTED' and not ignore(req.url) else None)
        try:
            yield page
        finally:
            ctx.close()

    def shot(self, page, name, **opts):
        if self.args.shots:
            page.screenshot(path=self.args.shots/(name+'.png'), **opts)

    def audit(self, page, name):
        if not self.args.axe:
            return
        page.add_script_tag(path=str(self.args.axe))
        violations = page.evaluate("""async () => {
          const result=await axe.run(document,{runOnly:{type:'tag',values:
            ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
          return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]);
        }""")
        assert not violations, (name, violations)

    def layout(self):
        issues=[]
        with self.page(reduced_motion='reduce') as page:
            page.goto(self.url)
            expect(page.locator('h1')).to_have_count(1)
            for width in WIDTHS:
                page.set_viewport_size({'width':width,'height':900 if width>=768 else 844})
                settled(page)
                try:
                    no_overflow(page, f'index at {width}px')
                    if width in (390,1440):
                        self.audit(page,f'index-{width}')
                except AssertionError as exc:
                    issues.append(str(exc))
            # Browser zoom reflows media queries; body.style.zoom does not.
            page.set_viewport_size({'width':640,'height':450})
            try:
                no_overflow(page,'index at 640px reflow (1280px at equivalent 200%)')
            except AssertionError as exc:
                issues.append(str(exc))
        assert not issues, issues

    def scene_point(self, page, stage):
        beat = page.locator(f'.beat[data-beat="{stage}"]')
        beat.evaluate("""e=>{const b=e.getBoundingClientRect();
          scrollTo({top: scrollY+(b.top+b.bottom-innerHeight)/2, behavior:'instant'});
        }""")
        canvas = page.locator(CANVAS)
        expect(canvas).to_have_attribute('data-stage',stage)
        settled(page)
        return canvas

    def film(self, mobile):
        width, height = (390,844) if mobile else (1440,900)
        with self.page(width=width,height=height,has_touch=mobile,is_mobile=mobile) as page:
            page.goto(self.url)
            canvas=page.locator(CANVAS)
            expect(canvas).to_have_attribute('data-ready','true')
            expect(canvas).to_be_visible()
            beats=page.locator('.beat[data-beat]').evaluate_all('els=>els.map(e=>e.dataset.beat)')
            assert beats == list(STAGES), beats
            no_overflow(page, f'active film at {width}px')
            frames, progresses = {}, []
            for i, stage in enumerate(STAGES):
                self.scene_point(page,stage)
                field=canvas.bounding_box()
                assert field and field['width']>0 and field['height']>0, stage
                progress=float(canvas.get_attribute('data-progress'))
                assert 0 <= progress <= 1, (stage, progress)
                frames[stage]=canvas.evaluate(SAMPLE)
                n=sum(p>28 for p in frames[stage])
                assert n >= 15 and max(frames[stage]) >= 45, (width, stage, 'empty canvas', n)
                for previous in STAGES[:i]:
                    diff=visual_delta(frames[previous], frames[stage])
                    assert diff >= 70, (width,stage,'canvas indistinguishable from '+previous,diff)
                progresses.append(progress)
                self.shot(page,f'film-{width}-{i+1}-{stage}')
                print(f'  {width}px {stage} scroll={page.evaluate("scrollY"):.0f} '
                      f'progress={progress:.3f} lit={n}', flush=True)
            assert progresses == sorted(progresses) and progresses[-1]-progresses[0] > .5, progresses
            for i in (3,1,0):
                stage = STAGES[i]
                self.scene_point(page,stage)
                back=float(canvas.get_attribute('data-progress'))
                assert abs(back-progresses[i]) <= .035, ('reverse progress',stage,back,progresses[i])
                frame=canvas.evaluate(SAMPLE)
                assert visual_delta(frame,frames[stage]) < max(190, visual_delta(frame,frames[STAGES[-1]])), (
                    'reverse did not redraw earlier plate',stage)
            if mobile:
                page.set_viewport_size({'width':320,'height':720})
                self.scene_point(page,'moth')
                no_overflow(page,'active film at 320px')
                page.locator('main a[href="#research"]:visible').first.tap()
                expect(page).to_have_url(self.url+'#research')
                expect(canvas).to_have_attribute('data-stage','boundary')
            else:
                page.evaluate("scrollTo({top:0,behavior:'instant'})")
                page.mouse.move(width/2,height/2)
                page.mouse.wheel(0,700)
                page.wait_for_function('scrollY > 200')
                page.mouse.wheel(0,-900)
                page.wait_for_function('scrollY < 10')

    def links(self):
        with self.page(reduced_motion='reduce') as page:
            for old, fragment in CASES:
                target=self.url+'#'+fragment
                page.goto('about:blank')
                page.goto(target)
                expect(page).to_have_url(target)
                expect(page.locator('#'+fragment)).to_be_visible()
                page.wait_for_function("""id=>{
                   const b=document.getElementById(id).getBoundingClientRect();
                   return b.top < innerHeight && b.bottom > 0;
                }""",arg=fragment)
                page.goto(urljoin(self.url,old))
                expect(page).to_have_url(target)
                expect(page.locator('#'+fragment)).to_be_visible()
            page.goto(self.url)
            ids = page.locator('[id]').evaluate_all('els=>els.map(e=>e.id)')
            assert len(ids) == len(set(ids)), 'duplicate IDs'
            local=page.locator('a[href]').evaluate_all("""els=>els.map(a=>new URL(a.href))
                .filter(u=>u.origin===location.origin && u.pathname===location.pathname && u.hash)
                .map(u=>decodeURIComponent(u.hash.slice(1)))""")
            missing = set(local).difference(ids)
            assert not missing, f'broken fragments: {missing}'
            for path, fragment in CASES:
                assert not page.locator(f'main a[href$="{path}"]').count(), (
                    f'{fragment} should not lead through the legacy path')

    def living_plate(self):
        with self.page() as page:
            page.goto(self.url)
            canvas=page.locator(CANVAS)
            expect(canvas).to_have_attribute('data-ready','true')
            self.scene_point(page,'moth')

            def wait_frames(frames):
                page.evaluate("""n=>new Promise(done=>{
                  const next=()=>{if(--n>0) requestAnimationFrame(next);else done()};
                  requestAnimationFrame(next)
                })""",frames)

            # Separate initial load and ordinary idle motion from the input.
            page.wait_for_load_state()
            page.wait_for_timeout(1050)
            first=canvas.evaluate(SAMPLE)
            wait_frames(18)
            idle=canvas.evaluate(SAMPLE)
            assert visual_delta(first,idle) > 4, 'canvas stops moving at idle'
            page.mouse.move(1070,330)
            expect(canvas).to_have_attribute('data-scan', 'tracking')
            wait_frames(25)
            assert visual_delta(idle,canvas.evaluate(SAMPLE)) > 20, 'tracking did not change the image'
            page.mouse.move(1435,895)
            expect(canvas).to_have_attribute('data-scan', 'rest')
            assert page.evaluate('scrollY') < 10, 'idle/hover moved the page'

    def anchors(self):
        with self.page() as page:
            page.goto(self.url)
            expect(page.locator(CANVAS)).to_have_attribute('data-ready','true')
            # Research is the single large visible entry point; the remaining
            # chapters are reached through native scrolling and deep fragments.
            link=page.locator('main a[href="#research"]:visible')
            expect(link).to_have_count(1)
            link.click()
            expect(page).to_have_url(self.url+'#research')
            expect(page.locator(CANVAS)).to_have_attribute('data-stage','boundary')
            page.keyboard.press('Home')
            page.wait_for_function('scrollY<10')
            expect(page.locator(CANVAS)).to_have_attribute('data-stage','moth')
            for anchor, stage in (
                ('research','boundary'),('projects','checkpoint'),('arena','arena'),('contact','signature')
            ):
                # Independent loads exercise bookmarks without racing a prior
                # in-document smooth hash scroll in the test itself.
                page.goto('about:blank')
                page.goto(self.url+'#'+anchor)
                page.wait_for_function("""id=>{
                  const b=document.getElementById(id).getBoundingClientRect();
                  return b.top < innerHeight && b.bottom > 0;
                }""",arg=anchor)
                expect(page.locator(CANVAS)).to_have_attribute('data-stage',stage)
            page.goto(self.url)
            page.keyboard.press('Tab')
            focus=page.locator(':focus')
            href=focus.get_attribute('href')
            assert href and href.startswith('#') and 'skip' in focus.inner_text().lower(), (
                'first Tab is not a skip link',focus.inner_text())
            page.keyboard.press('Enter')
            assert page.url.endswith(href)

    def interactions(self):
        with self.page() as page:
            page.goto(self.url)
            canvas = page.locator(CANVAS)
            expect(canvas).to_have_attribute('data-raster', 'ascii')
            shutter = page.locator('#shutter-toggle')
            angle = page.locator('#shutter-angle')
            expect(shutter).to_be_visible()
            expect(angle).to_be_visible()
            start = page.evaluate('scrollY')
            before = canvas.evaluate(SAMPLE)
            shutter.click()
            expect(shutter).to_have_attribute('aria-pressed', 'true')
            expect(canvas).to_have_attribute('data-scan', 'locked')
            page.mouse.move(4, 2)
            page.wait_for_function("""start=>scrollY===start &&
                document.querySelector('#film-canvas').dataset.scan==='locked'
            """, arg=start)
            page.wait_for_timeout(320)
            assert visual_delta(before, canvas.evaluate(SAMPLE)) > 15, 'lock only changed the control'

            angle.focus()
            page.keyboard.press('Home')
            expect(canvas).to_have_attribute('data-shutter-angle', '0')
            page.wait_for_timeout(260)
            left = canvas.evaluate(SAMPLE)
            page.keyboard.press('End')
            expect(canvas).to_have_attribute('data-shutter-angle', '100')
            page.wait_for_timeout(260)
            assert visual_delta(left, canvas.evaluate(SAMPLE)) > 15, 'range did not change the ASCII view'
            assert page.evaluate('scrollY') == start, 'shutter changed page position'
            shutter.click()
            expect(shutter).to_have_attribute('aria-pressed', 'false')

        with self.page(width=390, height=844, has_touch=True, is_mobile=True) as page:
            page.goto(self.url)
            slider = page.locator('#shutter-angle')
            expect(slider).to_be_visible()
            initial = slider.input_value()
            box = slider.bounding_box()
            touch = page.context.new_cdp_session(page)
            x = box['x'] + box['width']/2
            y = box['y'] + box['height']/2
            touch.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
            for step in range(1, 12):
                touch.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y-step*15}]})
                page.wait_for_timeout(18)
            touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            page.wait_for_function('scrollY > 60')
            expect(slider).to_have_value(initial)
            expect(page.locator('#shutter-toggle')).to_have_attribute('aria-pressed', 'false')
            page.locator('main a[href="#research"]').tap()
            expect(page).to_have_url(self.url+'#research')
            expect(page.locator(CANVAS)).to_have_attribute('data-stage', 'boundary')
            card = page.locator('details[data-artifact="gitea"]')
            trigger = card.locator('summary')
            trigger.scroll_into_view_if_needed()
            start = page.evaluate('scrollY')
            trigger.tap()
            expect(card).to_have_js_property('open', True)
            expect(card.locator('a[href*="GHSA-wxcq-p34j-7cjj"]')).to_be_visible()
            expect(page.locator(CANVAS)).to_have_attribute('data-artifact', 'gitea')
            assert page.evaluate('scrollY') == start, 'opening evidence changed page position'
            trigger.press('Space')
            expect(card).to_have_js_property('open', False)
            expect(page.locator(CANVAS)).to_have_attribute('data-artifact', 'none')

    def static(self, no_js):
        with self.page(width=390,height=844,java_script_enabled=not no_js,
                       reduced_motion='no-preference' if no_js else 'reduce') as page:
            page.goto(self.url)
            expect(page.locator('h1')).to_be_visible()
            expect(page.get_by_role('heading', name='nicetrykiddo', exact=True)).to_be_visible()
            body=page.locator('body').inner_text()
            assert 'movrax60' in body.lower()
            self.shot(page,'fallback-no-js' if no_js else 'fallback-reduced-motion')
            # Each credit uses a native disclosure even with scripts disabled.
            for cve, domain in zip(CVE_NAMES,('jenkins.io','github.com/go-gitea','cve.org')):
                credit=page.locator(f'details[data-artifact] a[href*="{domain}"]')
                expect(credit).to_have_count(1)
                item=credit.locator('xpath=ancestor::details[1]')
                trigger = item.locator('summary')
                trigger.focus()
                page.keyboard.press('Enter')
                expect(item).to_have_js_property('open', True)
                expect(item).to_contain_text(cve)
                expect(credit).to_be_visible()
                page.keyboard.press('Space')
                expect(item).to_have_js_property('open', False)
            for stage in STAGES:
                beat=page.locator(f'.beat[data-beat="{stage}"]')
                expect(beat).to_be_visible()
                assert beat.inner_text().strip(), stage
            if no_js:
                expect(page.locator(CANVAS)).to_have_css('opacity','0')
            page.goto('about:blank')
            page.goto(self.url)
            expect(page.locator(CANVAS)).to_have_css('opacity','0')
            assert page.locator('.stage-fallback').evaluate("""img=>{
                const b=img.getBoundingClientRect(),style=getComputedStyle(img);
                return img.naturalWidth>0&&b.width>80&&b.height>60&&
                    style.visibility!=='hidden'&&style.display!=='none'&&+style.opacity>0
            }"""), 'no visible fallback artwork'
            no_overflow(page,'no-JS' if no_js else 'reduced motion')
            page.locator('main a[href="#research"]:visible').first.click()
            expect(page).to_have_url(self.url+'#research')

    def stills_after_input(self):
        with self.page(width=390, height=650, reduced_motion='reduce') as page:
            page.goto(self.url+'#gitea')
            credit=page.locator('details[data-artifact="gitea"]')
            expect(credit).to_have_js_property('open', True)
            expect(page.locator(CANVAS)).to_have_css('opacity', '0')
            expect(page.locator('#research .chapter-poster')).to_have_css('display','block')
            expect(page.locator('#shutter-toggle')).to_be_hidden()
            credit.locator('summary').press('Space')
            expect(credit).to_have_js_property('open', False)
            credit.locator('summary').press('Enter')
            expect(credit).to_have_js_property('open', True)
            expect(page.locator(CANVAS)).to_have_css('opacity', '0')
            expect(page.locator('#research .chapter-poster')).to_have_css('display','block')

        with self.page(width=390, height=650) as page:
            page.goto(self.url+'#projects')
            expect(page.locator(CANVAS)).to_have_css('opacity', '1')
            expect(page.locator('#projects .chapter-poster')).to_have_css('display','none')
            page.emulate_media(reduced_motion='reduce')
            expect(page.locator(CANVAS)).to_have_css('opacity', '0')
            expect(page.locator('#projects .chapter-poster')).to_have_css('display','block')
            page.emulate_media(reduced_motion='no-preference')
            expect(page.locator(CANVAS)).to_have_css('opacity', '1')
            expect(page.locator('#projects .chapter-poster')).to_have_css('display','none')

    def missing_renderer(self):
        for fail in ('script', 'canvas'):
            with self.page(width=390, height=650,
                           allowed=('film.js?v=shutter-5',) if fail=='script' else ()) as page:
                if fail=='script':
                    page.route('**/film.js?*',lambda route: route.abort())
                else:
                    page.add_init_script("HTMLCanvasElement.prototype.getContext = () => null")
                page.goto(self.url+'#projects')
                expect(page.locator(CANVAS)).to_have_css('opacity','0')
                poster=page.locator('#projects .chapter-poster')
                expect(poster).to_have_css('display','block')
                image=poster.evaluate("e=>getComputedStyle(e).backgroundImage")
                assert 'observatory-checkpoint-portrait.webp' in image
                assert page.evaluate("""async image=> {
                    const img=new Image(); img.src=image.slice(5,-2);
                    try{await img.decode(); return img.naturalWidth>0}catch(_){return false}
                }""", image), (fail,image)
                card=page.locator('details[data-artifact="contextforge"]')
                card.locator('summary').press('Enter')
                expect(card).to_have_js_property('open', True)
                expect(card.get_by_role('link',name='ContextForge Source')).to_be_visible()

    def large_copy(self):
        for width,height,min_size in [(1440,900,22),(390,650,20),(320,740,20)]:
            with self.page(width=width,height=height) as page:
                page.goto(self.url)
                settled(page)
                expect(page.get_by_role('heading',name='nicetrykiddo',exact=True)).to_be_visible()
                assert page.evaluate("""() => [...document.fonts].some(
                    f=>f.family.includes('JetBrains Mono') && f.status==='loaded'
                )"""), 'self-hosted JetBrains Mono did not load'
                text=page.locator('main').evaluate("""main=>{
                  const walker=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
                  const r=document.createRange();
                  const text=[];let node;
                  while(node=walker.nextNode()){
                    const value=node.textContent.trim(),el=node.parentElement;
                    if(!value||el.closest('canvas,svg,script,[hidden],.visually-hidden'))continue;
                    if(el.closest('details:not([open])')&&!el.closest('summary'))continue;
                    r.selectNodeContents(node);
                    if(![...r.getClientRects()].some(b=>b.width>1&&b.height>1))continue;
                    const style=getComputedStyle(el);
                    if(style.visibility!=='visible')continue;
                    text.push([value,parseFloat(style.fontSize),style.fontFamily]);
                  }
                  return text;
                }""")
                assert text, 'missing visible portfolio labels'
                small=[word for word,size,font in text if size<min_size or 'JetBrains Mono' not in font]
                assert not small, (width,small)
                for label in ('the edge','follow the signal','selected builds','team on ctftime'):
                    assert not any(label in word.lower() for word,*_ in text), f'old explanatory copy: {label}'
                no_overflow(page,f'large mono labels at {width}px')

    def run(self):
        groups = [
            ('single-page layout across 10 widths, zoom reflow, optional 2 WCAG audits', self.layout),
            ('5 desktop pixel-distinct scenes, reverse, native wheel', lambda: self.film(False)),
            ('5 mobile pixel-distinct scenes, reverse, 320px touch', lambda: self.film(True)),
            ('idle and pointer motion on real canvas pixels', self.living_plate),
            ('large monospace labels, actual font loading, no old copy', self.large_copy),
            ('research entry, four deep links, native Home, and keyboard skip', self.anchors),
            ('direct case anchors and legacy bookmark redirects', self.links),
            ('shutter lock and angle pixels, touch evidence, keyboard close', self.interactions),
            ('reduced motion: artwork, credits, primary links', lambda: self.static(False)),
            ('no JavaScript: artwork, credits, primary links', lambda: self.static(True)),
            ('reduced motion remains static after deep links, disclosures and changing the setting', self.stills_after_input),
            ('chapter art, keyboard reading and sources survive failed script or canvas', self.missing_renderer),
        ]
        for label, action in groups:
            self.group(label, action)
        if self.issues:
            for failure in sorted(self.issues):
                print('FAIL resource/console:',failure)
        return int(bool(self.issues or self.failures))


def main():
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--url',help='home document URL; default serves the checkout on loopback')
    parser.add_argument('--shots',type=Path,help='capture directory outside the published site')
    parser.add_argument('--executable',type=Path,help='use a specified Chromium binary')
    parser.add_argument('--axe',type=Path,help='run optional local axe-core/axe.min.js')
    args=parser.parse_args()
    if args.shots:
        args.shots.mkdir(exist_ok=True,parents=True)
    if args.axe and not args.axe.is_file():
        parser.error('axe script does not exist')
    with serve(args.url) as url, sync_playwright() as p:
        browser=launch(p,args.executable)
        try:
            print(f'Chromium {browser.version}; axe={args.axe or "disabled"}',flush=True)
            return Suite(browser,url,args).run()
        finally:
            browser.close()


if __name__ == '__main__':
    raise SystemExit(main())
