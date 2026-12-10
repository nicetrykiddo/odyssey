# Odyssey / Blind Observatory

A dark, scroll-driven portfolio for `nicetrykiddo`. The site is one document: identity, research, projects, movrax60 team results and contact.

## Run locally

From the Odyssey repository root:

```sh
python3 -m http.server 8080
```

Open <http://127.0.0.1:8080/portfolio/>. The legacy Gitea and ContextForge URLs lead to `#gitea` and `#contextforge` on the main page. No frontend build or runtime package install is required.

## Composition

The design follows an ASCII hawkmoth through a basalt aperture. The beam tracks a wing vein into glass, cuts into a dark slab, passes three monoliths and ends on an engraved seal. Native scroll moves the camera forward and backward; the section links and evidence do not depend on the canvas. See the [reference notes](../REFERENCES.md) for the visual studies.

- `index.html` owns the large headings, proof links and section anchors. Edit copy in the matching `data-beat` section; keep the section attributes, IDs and source links intact.
- `film.js` owns the Canvas2D camera, geometry and glyph rendering.
- `film.css` owns type, responsive framing and reduced-motion layout. JetBrains Mono is bundled under its [SIL Open Font License](fonts/OFL-JetBrainsMono.txt).
- `art/` contains local artwork, including responsive opening stills for reduced motion and missing JavaScript.

## Review

1. **Opening:** Check that the handle and research link are visible immediately on desktop and on short/narrow phones. Verify real JetBrains Mono and large link text; long evidence labels should wrap without shrinking or clipping.
2. **Handoffs:** Check the midpoint of the wing-to-glass transition, then scroll forward, reverse mid-handoff and jump to research. The seam should remain recognizable as one camera passes through five distinct shapes.
3. **Browser sweep:** Check keyboard, wheel, touch, direct anchors, history, zoom, reduced motion, disabled JavaScript and blocked artwork. Re-run against the revision intended for delivery.

With Playwright and Chromium installed, run from the repo root:

```sh
python3 portfolio/qa/browser_check.py --shots /tmp/odyssey-film-shots
```

Use `--executable` to specify a Chromium binary or `--axe` to supply a local axe-core script. Automated checks complement review of motion and captures.
