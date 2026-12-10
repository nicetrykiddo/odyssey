# Odyssey / Blind Observatory

A dark, scroll-driven portfolio for `nicetrykiddo`. The site is one document: identity, research, projects, movrax60 team results and contact.

## Run locally

From the Odyssey repository root:

```sh
python3 -m http.server 8080
```

Open <http://127.0.0.1:8080/portfolio/>. The legacy Gitea and ContextForge URLs lead to `#gitea` and `#contextforge` on the main page. No frontend build or runtime package install is required.

## Composition

An ASCII hawkmoth leads through a basalt aperture. The beam tracks a wing vein into glass, cuts into a dark slab, passes three monoliths and ends on an engraved seal. The entire scene is composed in glyphs across the viewport, including the architecture, shadows and horizon. The renderer samples a low-resolution world buffer and paints each cell as an ASCII glyph or a space instead of showing a conventional image underneath. Native scroll moves the camera forward and backward. The large headings, source links and results are real HTML, separate from the artwork. See the [reference notes](../REFERENCES.md) for the visual studies.

- `index.html` owns the large headings, proof links and section anchors. Edit copy in the matching `data-beat` section; keep the section attributes, IDs and source links intact.
- `film.js` owns the Canvas2D camera, geometry and full-screen ASCII rendering.
- `film.css` owns type, responsive framing and reduced-motion layout. JetBrains Mono is bundled under its [SIL Open Font License](fonts/OFL-JetBrainsMono.txt).
- `art/` contains local artwork, including wide and portrait stills exported from the five ASCII scenes. The opening still covers initial loading; each chapter has its own still when motion is reduced or the renderer cannot start (including blocked JavaScript or unavailable Canvas2D). The artwork contains no baked-in headings or links.

## Review

1. **Opening:** Check that the handle and research link are visible immediately on desktop and on short/narrow phones. Verify real JetBrains Mono and large link text; long evidence labels should wrap without shrinking or clipping.
2. **Handoffs:** Check that the glyph field continues through the full viewport, including the bottom of portrait frames. Inspect the midpoint of the wing-to-glass transition, then scroll forward, reverse mid-handoff and jump to research. The seam should remain recognizable as one camera passes through five distinct shapes.
3. **Browser sweep:** Check keyboard, wheel, touch, direct anchors, history and zoom. Confirm that all five chapters, including both legacy links, have their own artwork with reduced motion, disabled JavaScript, or blocked Canvas2D. Open a dossier while reduced motion is active and check the chapter still stays visible. Block the artwork to check that all text and links remain usable. Re-run against the revision intended for delivery.

With Playwright and Chromium installed, run from the repo root:

```sh
python3 portfolio/qa/browser_check.py --shots /tmp/odyssey-film-shots
```

Use `--executable` to specify a Chromium binary or `--axe` to supply a local axe-core script. Automated checks complement review of motion and captures.
