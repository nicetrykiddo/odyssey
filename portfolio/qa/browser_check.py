#!/usr/bin/env python3
"""Browser regression checks for the Odyssey portfolio.

Install:  python -m pip install playwright && python -m playwright install chromium
Run:      python portfolio/qa/browser_check.py --shots /tmp/odyssey-shots
Optional: --executable /path/to/chromium --axe /path/to/axe.min.js
No server, npm packages, or internet connection are required by the website.
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import shutil
import sys
from threading import Thread
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CASES = ('research/gitea.html', 'projects/contextforge.html')
WIDTHS = (320, 360, 375, 390, 412, 600, 768, 820, 900, 1024, 1280, 1440, 1920)
SECTIONS = ('top', 'research', 'projects', 'arena', 'toolkit', 'contact')


class QuietHandler(SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        # The offline-artwork test deliberately aborts image transfers.
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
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


def launch(p, args):
    opts = {'headless': True}
    if args.chromium_args:
        opts['args'] = json.loads(args.chromium_args)
    if args.executable:
        return p.chromium.launch(executable_path=str(args.executable.resolve()), **opts)
    try:
        return p.chromium.launch(**opts)
    except Error:
        for command in ('chromium', 'chromium-browser', 'google-chrome'):
            binary = shutil.which(command)
            if binary:
                return p.chromium.launch(executable_path=binary, **opts)
        raise


def bounds(page):
    return page.evaluate("""() => {
      const w = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      const offenders = [...document.querySelectorAll('main *')].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && (r.right > w + 1 || r.left < -1)
      }).slice(0,5).map(el => el.tagName+'.'+el.className);
      return {w, sw, offenders}
    }""")


def check_bounds(page, name):
    b = bounds(page)
    assert b['sw'] <= b['w'] + 1, f"{name}: {b}"


def loaded(page):
    page.wait_for_load_state('load')
    page.evaluate('document.fonts.ready.then(() => true)')


class Suite:
    def __init__(self, browser, url, args):
        self.browser, self.url, self.args = browser, url, args
        self.errors, self.net = [], set()
        self.pages = [('index', url)] + [(Path(x).stem, urljoin(url, x)) for x in CASES]

    def check(self, label, fn):
        try:
            fn()
            print('PASS', label, flush=True)
        except (AssertionError, Error) as exc:
            self.errors.append(label)
            print(f'FAIL {label}: {exc}', flush=True)

    @contextmanager
    def page(self, allow_failures=False, **opts):
        ctx = self.browser.new_context(viewport={'width': 1440, 'height': 900}, **opts)
        page = ctx.new_page()
        page.set_default_timeout(3500)
        page.on('pageerror', lambda err: self.net.add(f'JS: {err}'))
        if not allow_failures:
            page.on('response', lambda res: self.net.add(f'HTTP {res.status} {res.url}')
                    if res.status >= 400 else None)
            page.on('requestfailed', lambda req: self.net.add(f'{req.failure} {req.url}')
                    if req.failure != 'net::ERR_ABORTED' else None)
        try:
            yield page
        finally:
            ctx.close()

    def audit(self, page, title):
        if not self.args.axe:
            return
        page.add_script_tag(path=str(self.args.axe))
        failures = page.evaluate("""async () => {
          const r=await axe.run(document, {runOnly:{type:'tag', values:
              ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
          return r.violations.map(v => [v.id, v.nodes.slice(0,4).map(n => n.target)]);
        }""")
        assert not failures, f'axe {title}: {failures}'

    def layout(self, name, url):
        issues = []
        with self.page(reduced_motion='reduce') as page:
            page.goto(url)
            loaded(page)
            expect(page.locator('h1')).to_have_count(1)
            backgrounds = []
            for scheme in ('light', 'dark'):
                page.emulate_media(color_scheme=scheme, reduced_motion='reduce')
                backgrounds.append(page.evaluate("getComputedStyle(document.body).backgroundColor"))
            assert backgrounds[0] == backgrounds[1], f'light preference changed dark theme: {backgrounds}'
            for width in WIDTHS:
                height = 844 if width < 800 else 900
                page.set_viewport_size({'width': width, 'height': height})
                b = bounds(page)
                if b['sw'] > b['w'] + 1:
                    issues.append((width, b))
                if name == 'index':
                    overlaps = page.evaluate("""() => {
                      const a=document.querySelector('.brand').getBoundingClientRect();
                      return [...document.querySelectorAll('.masthead nav a')].filter(link=>{
                         const b=link.getBoundingClientRect();
                         return b.width && a.left<b.right && a.right>b.left &&
                            a.top<b.bottom && a.bottom>b.top;
                      }).map(a=>a.textContent.trim());
                    }""")
                    if overlaps:
                        issues.append((width, 'brand intersects nav', overlaps))
                if width not in (390,1440):
                    continue
                page.evaluate('window.scrollTo(0,0)')
                # Native lazy images are fetched as a reader moves down the page.
                for img in page.locator('img').all():
                    if img.is_visible():
                        img.scroll_into_view_if_needed()
                        try:
                            expect(img).to_have_js_property('complete', True)
                            assert img.evaluate('el => el.naturalWidth > 0')
                        except (AssertionError, Error):
                            issues.append(f'broken image {img.get_attribute("src")}')
                page.evaluate('window.scrollTo(0,0)')
                if self.args.shots:
                    page.screenshot(path=self.args.shots/f'{name}-{width}.png', full_page=True)
                    page.screenshot(path=self.args.shots/f'{name}-{width}-viewport.png')
                try:
                    self.audit(page, f'{name} at {width}')
                except AssertionError as ex:
                    issues.append(str(ex))
        assert not issues, str(issues)

    def sections(self):
        with self.page(reduced_motion='reduce') as page:
            page.goto(self.url)
            ids = page.locator('[id]').evaluate_all('els => els.map(e=>e.id)')
            assert len(ids) == len(set(ids)), 'duplicate fragment IDs'
            # A section may intentionally use a separate, semantic navigation label.
            empty_links = page.locator('main a[href]').evaluate_all(
                "els=>els.filter(a=>!a.innerText.trim()&&!a.ariaLabel&&!a.querySelector('img[alt]')).map(a=>a.href)")
            assert not empty_links, ('unnamed links', empty_links)
            assert set(SECTIONS) <= set(ids), set(SECTIONS) - set(ids)
            # Follow all local fragments, resolving links as the browser does.
            for name,url in self.pages:
                page.goto(url)
                dead = page.locator('a[href]').evaluate_all("""els => els.map(a=>a.href)
                    .map(h=>new URL(h)).filter(u=>u.origin===location.origin &&
                      u.pathname===location.pathname && u.hash && !document.getElementById(decodeURIComponent(u.hash.slice(1))))
                    .map(u=>u.hash)""")
                assert not dead, (name,dead)

    def case_journey(self, path):
        with self.page(reduced_motion='reduce') as page:
            case = urljoin(self.url,path)
            page.goto(self.url)
            link = page.locator('a[href]:visible')
            link = next((el for el in link.all() if el.evaluate('a => a.href') == case), None)
            assert link, f'missing visible case link {path}'
            link.scroll_into_view_if_needed()
            start_y = page.evaluate('scrollY')
            link.click()
            expect(page).to_have_url(case)
            loaded(page)
            assert page.locator('h1').inner_text().strip(), 'missing case title'
            assert page.locator('main a[href^="https://"]').count(), 'no primary source'
            page.go_back()
            loaded(page)
            page.wait_for_function('y => Math.abs(scrollY-y)<90',arg=start_y)
            page.goto(case)
            back = [a for a in page.locator('a[href]').all() if a.is_visible()
                    and a.evaluate("""a=>a.origin===location.origin &&
                          /(?:\\/|\\/index\\.html)$/.test(a.pathname)""")]
            assert back, 'no visible return to index'
            back[0].click()
            expect(page.locator('#research')).to_be_attached()
            page.goto(case)
            adjacent = urljoin(self.url, next(other for other in CASES if other != path))
            cross = next((a for a in page.locator('main a[href]').all()
                          if a.evaluate('a=>a.href') == adjacent), None)
            assert cross, 'missing link to adjacent case'
            cross.click()
            expect(page).to_have_url(adjacent)

    def case_motion(self, path):
        with self.page() as page:
            page.goto(urljoin(self.url, path))
            plate, figure = page.locator('.plate'), page.locator('.specimen')
            expect(plate).to_be_visible()
            assert figure.evaluate("e=>getComputedStyle(e).animationIterationCount==='infinite'"), 'no idle motion'
            plate.hover()
            page.wait_for_function("getComputedStyle(document.querySelector('.floater')).transform!=='none'")
            text = page.locator('.copy h2').first
            if page.evaluate("CSS.supports('animation-timeline: view()')"):
                def sample(offset):
                    text.evaluate("""(e,d)=>scrollTo({top: e.getBoundingClientRect().top+
                        scrollY-innerHeight+d,behavior:'instant'})""",offset)
                    return text.evaluate("""e=>new Promise(done=>requestAnimationFrame(()=>
                        requestAnimationFrame(()=>done(+getComputedStyle(e).opacity))))""")
                assert sample(-80) < sample(300), 'scroll did not reveal case copy'
            page.emulate_media(reduced_motion='reduce')
            assert figure.evaluate("e=>getComputedStyle(e).animationName==='none'")
            assert text.evaluate("e=>+getComputedStyle(e).opacity===1")

    def zoom(self):
        with self.page(reduced_motion='reduce') as page:
            page.goto(self.url)
            page.evaluate("document.body.style.zoom='200%'")
            for mode in ('ascii','print'):
                b=page.locator(f'[data-mode="{mode}"]')
                b.scroll_into_view_if_needed()
                b.click()
                expect(b).to_have_attribute('aria-pressed','true')
                check_bounds(page,'200% content zoom')
            for name in SECTIONS[1:]:
                page.locator('#'+name).scroll_into_view_if_needed()
                check_bounds(page,'200% zoom: '+name)

    def modes(self, mobile):
        with self.page(has_touch=mobile, is_mobile=mobile, reduced_motion='reduce') as page:
            page.set_viewport_size({'width':390 if mobile else 1440,'height':844})
            page.goto(self.url)
            loaded(page)
            btns = {m:page.locator(f'[data-mode="{m}"]') for m in ('print','ascii')}
            btns['ascii'].scroll_into_view_if_needed()
            # Anchor clicks shouldn't alter the section box or document scroll.
            initial = page.locator('#research').evaluate('s => s.getBoundingClientRect().top + scrollY')
            start_y = page.evaluate('scrollY')
            for i,mode in enumerate(('ascii','print','ascii')):
                b = btns[mode]
                if mobile:
                    b.tap()
                else:
                    b.focus()
                    page.keyboard.press('Space' if i%2 == 0 else 'Enter')
                assert b.get_attribute('aria-pressed') == 'true'
                assert btns['print' if mode=='ascii' else 'ascii'].get_attribute('aria-pressed') == 'false'
            assert abs(page.evaluate('scrollY')-start_y) < 4, 'mode input moved reading position'
            assert abs(page.locator('#research').evaluate('s=>s.getBoundingClientRect().top + scrollY')-initial) < 2
            if self.args.shots:
                page.evaluate('window.scrollTo(0,0)')
                page.screenshot(path=self.args.shots/f'ascii-{"phone" if mobile else "desktop"}.png')
            if mobile:
                for height in (680,850):
                    page.set_viewport_size({'width':390,'height':height})
                    btns['print'].scroll_into_view_if_needed()
                    btns['print'].tap()
                    check_bounds(page,'resized mobile toolbar')

    def keyboard(self):
        with self.page(reduced_motion='reduce') as page:
            page.goto(self.url)
            page.keyboard.press('Tab')
            first = page.locator(':focus')
            target = first.get_attribute('href')
            assert target and target.startswith('#'), 'first Tab should offer skip navigation'
            page.keyboard.press('Enter')
            assert page.url.endswith(target), 'skip link did not activate'
            page.goto(self.url)
            for _ in range(40):
                page.keyboard.press('Tab')
                focused = page.locator(':focus')
                if focused.count() and focused.get_attribute('data-mode')=='ascii':
                    page.keyboard.press('Space')
                    expect(focused).to_have_attribute('aria-pressed','true')
                    return
            raise AssertionError('specimen not reachable using Tab')

    def no_script(self):
        with self.page(java_script_enabled=False) as page:
            for name,url in self.pages:
                page.goto(url)
                expect(page.locator('h1')).to_be_visible()
                assert page.locator('h1').evaluate('el=>el.getBoundingClientRect().height>0 && +getComputedStyle(el).opacity>0')
                assert page.locator('main a[href]').count()
            page.goto(self.url)
            for sec in SECTIONS[1:]:
                el=page.locator('#'+sec)
                expect(el).to_be_visible()
                assert el.inner_text().strip(), sec
            assert 'movrax60' in page.locator('main').inner_text().lower()
            assert page.locator('#arena table tbody tr').count() >= 3, 'team results depend on JS'
            assert page.locator('#research .records li').count() == 3, 'missing credited disclosures'
            page.locator('a[href$="research/gitea.html"]').first.click()
            expect(page.locator('h1')).to_be_visible()
            assert page.url.endswith(CASES[0])

    def scroll_and_controls(self):
        with self.page() as page:
            page.goto(self.url)
            loaded(page)
            action=page.locator('.action')
            action.click()
            assert page.url.endswith('#research')
            top=page.locator('a[href="#top"]').last
            top.click()
            page.wait_for_function('scrollY<5')
            # An anchor's compositor scroll can briefly consume the next wheel
            # event after visually reaching zero. Test wheel gestures on a fresh
            # document, independently from the preceding long anchor jump.
            page.goto('about:blank')
            page.goto(self.url)
            loaded(page)
            page.mouse.move(450,500)
            page.mouse.wheel(0,800)
            page.wait_for_function('scrollY>250')
            page.mouse.wheel(0,-1000)
            page.wait_for_function('scrollY<5')
            plate=page.locator('.plate-field')
            plate.scroll_into_view_if_needed()
            buttons=page.locator('[data-mode]').all()
            for b in buttons:
                r=b.bounding_box()
                assert r['width'] >= 24 and r['height'] >= 24, ('small target',r)
            # Dispatch same-task rapid choices, then sample the settled visual,
            # rather than relying on Playwright's click stability waits.
            page.evaluate("""() => {
              for(const m of ['ascii','print','ascii','print','ascii'])
                document.querySelector('[data-mode="'+m+'"]').click()
            }""")
            expect(page.locator('[data-mode=ascii]')).to_have_attribute('aria-pressed','true')
            maximum = page.locator('.moth, .mode').evaluate_all(
                "els=>Math.max(...els.flatMap(e=>getComputedStyle(e).transitionDuration.split(',').map(t=>parseFloat(t))))")
            assert maximum <= .30, f'mode response takes {maximum} seconds'
            page.wait_for_function("Number(getComputedStyle(document.querySelector('.ascii-moth')).opacity)>.99")
            assert plate.get_attribute('aria-label'), 'ASCII view must retain the specimen description'

    def home_motion(self):
        with self.page() as page:
            page.goto(self.url)
            loaded(page)
            hero = page.locator('.plate-field')
            idle = page.locator('.specimen-idle')
            hover = page.locator('.specimen-hover')
            running = idle.evaluate("e=>e.getAnimations().some(a=>a.effect.getTiming().iterations===Infinity)")
            assert running, 'hero specimen has no idle animation'
            def transform(el):
                return el.evaluate('e=>getComputedStyle(e).transform')
            start = transform(hover)
            hero.hover()
            page.wait_for_function("s=>getComputedStyle(document.querySelector('.specimen-hover')).transform!==s",arg=start)
            for sel in ('#projects .section-lead[data-reveal]', '#projects .feature[data-reveal]'):
                part = page.locator(sel)
                before = part.evaluate("e=>[e.className,getComputedStyle(e).opacity,getComputedStyle(e).transform]")
                part.scroll_into_view_if_needed()
                page.wait_for_function("""([sel,old])=>{const e=document.querySelector(sel);
                    return JSON.stringify([e.className,getComputedStyle(e).opacity,getComputedStyle(e).transform])!==JSON.stringify(old)
                  }""",arg=[sel,before])
                page.wait_for_function("sel=>+getComputedStyle(document.querySelector(sel)).opacity>.99",arg=sel)
            figure=page.locator('#projects .diagram')
            assert figure.evaluate("e=>getComputedStyle(e).animationName.includes('figureEnter')"), 'figure has no scroll reveal'
            assert figure.locator('.diagram-motion').evaluate(
                "e=>e.getAnimations().some(a=>a.effect.getTiming().iterations===Infinity)"), 'project figure has no idle motion'
            page.emulate_media(reduced_motion='reduce')
            page.goto(self.url)
            assert idle.evaluate("e=>!e.getAnimations().some(a=>a.effect.getTiming().iterations===Infinity)")
            assert page.locator('[data-reveal]').evaluate_all(
                "els=>els.every(e=>+getComputedStyle(e).opacity>.99)"), 'reduced-motion content not settled'
            expect(page.locator('[data-mode=print]')).to_have_attribute('aria-pressed','true')

    def failed_ascii(self):
        with self.page(allow_failures=True) as page:
            page.route('**/hawkmoth-ascii.svg',lambda route:route.abort())
            page.goto(self.url)
            loaded(page)
            printed = page.locator('.print-moth')
            assert printed.evaluate('e=>e.complete && e.naturalWidth>0')
            ascii_button=page.locator('[data-mode=ascii]')
            if ascii_button.is_visible() and ascii_button.is_enabled():
                ascii_button.click()
            readable = page.locator('.fallback-moth').is_visible() or printed.evaluate(
                "e=>e.getBoundingClientRect().width>0 && +getComputedStyle(e).opacity>.99")
            assert readable, 'ASCII failure left the specimen empty'

    def silhouette(self):
        # Compare visible pixels on both plates. This catches SVG text rows
        # stretching to the full canvas width when whitespace is collapsed.
        with self.page(reduced_motion='reduce') as page:
            page.goto(self.url)
            loaded(page)
            widths=page.locator('.moth').evaluate_all("""ims=>ims.map(im=>{
                const c=document.createElement('canvas');c.width=300;c.height=160;
                const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);
                const d=ctx.getImageData(0,0,c.width,c.height).data;
                return [.13,.27,.44,.60,.74].map(f=>{
                    let left=c.width,right=-1;
                    for(let y=Math.floor(c.height*f);y<Math.floor(c.height*f)+5;y++){
                        for(let x=0;x<c.width;x++){
                            if(d[(x+c.width*y)*4+3]>24){left=Math.min(left,x);right=Math.max(right,x)}
                        }
                    }
                    return Math.max(0,(right-left)/c.width);
                })
            })""")
            assert len(widths)==2 and all(w[0] > .70 and .005 < w[-1] < .25 for w in widths), widths
            assert max(abs(x-y) for x,y in zip(*widths)) < .10, f'print and ASCII contours diverged: {widths}'

    def slow_art(self):
        with self.page(allow_failures=True) as page:
            page.route('**/*',lambda rt:rt.abort() if rt.request.resource_type=='image' else rt.continue_())
            page.goto(self.url,wait_until='domcontentloaded')
            expect(page.locator('h1')).to_be_visible()
            target=page.locator('a[href$="research/gitea.html"]').first
            target.click()
            assert page.url.endswith(CASES[0]), 'site requires art to load before navigating'

    def run(self):
        for name,url in self.pages:
            self.check(f'{name}: 13 widths, images, captures and optional axe',lambda: self.layout(name,url))
        self.check('local section IDs and links',self.sections)
        for path in CASES:
            self.check('navigation, direct open, scroll restoration: '+path,lambda:self.case_journey(path))
            self.check('case scroll, idle, hover, reduced motion: '+path,lambda:self.case_motion(path))
        self.check('200% content zoom',self.zoom)
        self.check('keyboard mode changes and stable plate',lambda:self.modes(False))
        self.check('touch mode changes and mobile viewport heights',lambda:self.modes(True))
        self.check('Tab order and skip navigation',self.keyboard)
        self.check('native wheel, rapid rendering feedback and controls',self.scroll_and_controls)
        self.check('no JavaScript',self.no_script)
        self.check('home scroll reveals, idle, hover and reduced motion',self.home_motion)
        self.check('navigation with artwork blocked',self.slow_art)
        self.check('one missing plate has a readable fallback',self.failed_ascii)
        self.check('print/ASCII silhouette contour alignment',self.silhouette)
        if self.net:
            self.errors.append('resource/JavaScript errors')
            for err in sorted(self.net):
                print('FAIL',err)
        return 1 if self.errors else 0


def main():
    parser=argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--url',help='home document URL; default: serve this checkout on loopback')
    parser.add_argument('--shots',type=Path,help='output directory outside the published site')
    parser.add_argument('--executable',type=Path,help='optional Chromium executable path')
    parser.add_argument('--chromium-args',help='JSON list of additional Chromium flags')
    parser.add_argument('--axe',type=Path,help='optional local axe-core/axe.min.js')
    args=parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True,exist_ok=True)
    with serve(args.url) as url, sync_playwright() as p:
        browser=launch(p,args)
        print('Chromium',browser.version, '|', 'axe '+str(args.axe) if args.axe else 'axe skipped',flush=True)
        try:
            return Suite(browser,url,args).run()
        finally:
            browser.close()


if __name__=='__main__':
    sys.exit(main())
