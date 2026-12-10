# Odyssey / The Edge of Trust

A dark, scroll-driven portfolio for Garv / `nicetrykiddo`. Research, projects, competition and contact live in one document.

## Run locally

From the Odyssey repository root:

```sh
python3 -m http.server 8080
```

Open <http://127.0.0.1:8080/portfolio/>. The old Gitea and ContextForge URLs lead to `#gitea` and `#contextforge` on the main page.

## The Service Cut

The design follows one camera through an inspection passage: an ASCII hawkmoth above a light table, a glass partition, a checkpoint workbench, an arena bay and an engraved exit plate. The moth’s wing vein is meant to become the edge of the partition and carry the viewer forward. Each location needs its own silhouette and practical light, but the route should feel continuous in both scroll directions. See the [reference notes](../REFERENCES.md) for the visual studies.

- `index.html` owns copy, evidence links and section anchors. To replace placeholder headlines or short captions, edit the text inside the matching `data-beat` section. Keep the section attributes, IDs and source links in place.
- `film.js` owns the Canvas2D stage, scroll state and glyph rendering. The design calls for a shared camera and layered occlusion, not separate scenes that fade into one another.
- `film.css` owns responsive framing, text placement, and the motion-off layout. The text and evidence links are HTML, independent of the canvas.

No frontend build or runtime package install is required.

## Review gates

The reference and design pass hands the shot plan to environment and motion implementation. A separate visual reviewer and browser QA check the result after each handoff:

1. **Greyscale pass:** Inspect opening-to-partition frames on desktop and portrait. The space should read before color, text or particles; the shared edge should be visible at the midpoint.
2. **Motion pass:** Scroll forward, reverse mid-handoff and jump directly to research. Confirm the same camera path and landmarks without a blank frame or scroll lock.
3. **Full passage:** Check all five shots together. Confirm that the bench, arena and exit read as different places along one route, with a separate portrait composition and a usable still.
4. **Browser sweep:** Inspect desktop, standard portrait and short/narrow screens. Exercise wheel, touch, keyboard, links and history; check zoom, reduced motion, disabled JavaScript and blocked artwork. Re-run on the exact revision intended for delivery.

With Playwright and Chromium installed, run from the repo root:

```sh
python3 portfolio/qa/browser_check.py --shots /tmp/odyssey-film-shots
```

Use `--executable` to specify a Chromium binary or `--axe` to supply a local axe-core script. The automated checks complement, rather than replace, review of motion and captures.
