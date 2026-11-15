# Asset libraries — file-based illustration packs

> Added after v0.21.0. First library: **Open Doodles** (Pablo Stanley, CC0).
> Editor entry: **Apps → Illustration libraries**.

The 48 in-house illustrations (`src/lib/assets/illustrations.ts`) are inlined in
the JS bundle. That does not scale to thousands of files, so larger packs are
plain files under `public/asset-libs/` and are loaded **on demand**:

```
public/asset-libs/
  index.json                      ← tiny list of libraries (generated)
  <library-id>/
    manifest.json                 ← items, categories, license metadata
    LICENSE.txt                   ← licence text / attribution notes
    svg/<category>/<name>.svg     ← the assets
```

Loading order in the editor: `index.json` → the selected library's
`manifest.json` → each SVG only when its thumbnail scrolls into view or when it
is inserted. Inserting fetches the SVG and embeds it as a data URL (same as the
built-in illustrations), so exports stay self-contained. The aspect ratio of the
SVG is kept (`addAssetSvg` in `components/editor/add-element.ts`).

## Adding a library

1. Create `public/asset-libs/<id>/` with the files and a `manifest.json`:

   ```json
   {
     "id": "my-pack", "name": "My Pack", "author": "…", "source": "https://…",
     "license": "CC0-1.0", "licenseUrl": "https://…",
     "attribution": "none-required",          // or "required" + "attributionText"
     "kind": "illustration",
     "categories": [{ "id": "people", "label": "People" }],
     "count": 2,
     "items": [
       { "id": "people-a", "name": "A", "category": "people", "tags": ["a"],
         "file": "svg/people/a.svg", "w": 800, "h": 600, "bytes": 12345 }
     ]
   }
   ```

   `w`/`h` come from the SVG `viewBox`; `bytes` is the file size. Put the
   licence text in `LICENSE.txt` and a line in `THIRD-PARTY-SOURCES-AR.txt`.
2. `node scripts/build-asset-index.mjs` — regenerates `index.json`.
3. `npm test` — `src/lib/assets/asset-libs.test.ts` checks every file exists, is
   a standalone SVG (no scripts, event handlers or external hrefs), sizes match,
   and license metadata is present.

Only add assets whose licence allows redistribution inside the app. For
licences that require attribution (CC BY, CC BY-SA) set `"attribution":
"required"` and fill `attributionText`; the panel shows it under the grid.

## Keeping the repository under GitHub's limits

GitHub's web uploader accepts files up to 25 MB (100 MB with git). Each library
is its own folder, so a library can be zipped, committed or hosted separately;
no single file has to approach the limit (the biggest Open Doodles SVG is
~245 KB). `index.json` is the only file shared between libraries.

## Open Doodles import

`scripts/import-asset-lib-opendoodles.mjs <dir>` turned the raw download into the
library: it keeps the `.svg` files of Illustrations / Compositions / Templates /
Website Example (91 files, ~7.5 MB), strips the XML prolog, Sketch generator
comments, `<title>`/`<desc>` and inter-tag whitespace, and writes the manifest.
The `.psd/.ai/.sketch` sources and PNG/GIF previews are not shipped.
Categories: characters (33), scenes (24), extras (20), layouts (14).

Known limits: assets are inserted as images (not editable vectors); the
`layouts` category uses Avenir Next / SF Pro, which fall back to a default
sans-serif where those fonts are not installed.
