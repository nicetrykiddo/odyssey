# nicetrykiddo / portfolio

A dark editorial field journal for Garv's security research, software projects, and competitive work with movrax60. This directory is a standalone static site. It does not depend on the `nicetrykiddo` Git pointer elsewhere in Odyssey.

## Preview

From the repository root, run:

```sh
python3 -m http.server 8080
```

Open <http://127.0.0.1:8080/portfolio/>. The two case studies are directly addressable at `portfolio/research/gitea.html` and `portfolio/projects/contextforge.html`. Hosting only this directory also works; the site uses relative internal links.

## Design plan

1. Open with an actual hook and one memorable subject: an engraved hawkmoth, seen in print and ASCII. Keep the name, research focus, and first link available before any animation.
2. Give the three disclosures a human-readable index and primary links. Make selected projects and CTF team results distinct editorial beats instead of repeating the same card. Include a practical toolkit and a direct way to find the author.
3. Use scroll to introduce text and plates; use slow idle motion and fast hover feedback within the art. Keep normal native scrolling, keyboard navigation, stable layout, and readable static output when motion or scripts are off.
4. Check the home page and direct case routes at wide desktop, narrow phone and in-between widths. Exercise the work links, specimen controls, back navigation, keyboard, touch, reduced motion, and no JavaScript. Inspect page captures, not only DOM assertions.

## Skills, frameworks, libraries, and tools

| Area | Best fit for this portfolio | Use something heavier when… |
| --- | --- | --- |
| Art direction and writing | Editorial hierarchy, short hooks, typography, ASCII illustration, Figma or pen-and-paper storyboards | Blender is a good choice if the visual depends on an original 3D model, lighting or camera work. |
| Layout and publishing | Semantic HTML, CSS Grid, responsive typography and native links; no client framework needed | Astro is a good upgrade for many case studies, shared layouts and content collections. React or Next.js earns its place for an actual application layer. |
| Motion | CSS transitions and keyframes, Intersection Observer and reduced-motion queries | GSAP fits long coordinated scroll timelines; Anime.js works for more involved SVG sequences; Three.js is for a genuinely 3D scene. |
| UI and data | Native controls and readable tables; choose custom visuals only where they help the work | React Bits, Kokonut UI, and Watermelon UI are references to evaluate for React interfaces; Apache ECharts fits an interactive results archive, not a short list. |
| Quality and polish | Playwright, Chromium, axe-core, keyboard testing, screenshot review and browser DevTools | Add WebKit, Firefox and physical phone testing when cross-browser confidence matters. |

## Reference interpretation

The existing [reel-by-reel notes](../REFERENCES.md) supply the detailed source-to-check mapping. This version uses their intent: a clear hook, rapid control feedback, a subject that stays anchored between visual states, distinct projects, natural scrolling, and motion that never hides the work. Those earlier notes are not a test report for this build.

Igloo's production team described using distinct silhouettes in its [case study](https://www.awwwards.com/igloo-inc-case-study.html). This design takes the composition principle rather than recreating the ice or 3D scene. [Unslop Anything](https://github.com/erkamyaman/unslop-anything) served as a visual review reference, not as a runtime dependency.

## Browser regression checks

The optional test under `qa/` is development-only. The published site has no Playwright or npm runtime dependency.

```sh
python -m pip install playwright
python -m playwright install chromium
python portfolio/qa/browser_check.py --shots /tmp/odyssey-shots
```

Pass `--axe /path/to/axe.min.js` to include the automated accessibility audit. A local Chromium binary can be selected with `--executable`.

### Verified in this build

Chromium passed all 18 check groups. The index and both case studies were tested at 13 widths from 320 to 1920 CSS pixels. Six automated axe WCAG A/AA scans (three pages at two widths) reported zero violations. Navigation, case history, 200% zoom, touch, keyboard, rapid mode switching, no JavaScript, missing artwork, reduced motion, scroll reveals, idle and hover motion passed. The test also compares the two specimen silhouettes. Desktop and phone screenshots were manually inspected after fixing the ASCII renderer, arrow glyphs, and headline spacing.

These are cloud browser and emulation results. Physical devices, Safari, and Firefox were not part of this run.
