# Fingerprinted file addresses (0.12.17)

## Observe

- GitHub Pages serves every file with a ten-minute cache and stable addresses. After a release a browser can hold some old files and fetch others new, and run a mix.
- The page names two files (`styles.css`, `ui/main.js`) and an import map entry. Scripts import each other by relative address. Two scripts named files relative to the page: the terrain atlas and the recordings.
- Unit tests and smokes import from `dist/` by fixed paths.

## Orient

- Renaming each file by its own hash means rewriting every import in every compiled script, with cycles to handle. A single folder named after a hash of all files gives the same guarantee with one rewrite of the page.
- `dist/` must keep its layout for the tests, so the fingerprinted layout is a staging step, not the build.

## Decide

- `scripts/publish-site.mjs`: hash every file in `dist/` except the pages (path and content, sorted), copy them to `<out>/v/<hash>/`, and write the pages at the top with `./…` addresses pointed into that folder.
- Scripts address the atlas and the recordings from `import.meta.url`, so they work in both layouts.
- CI stages Pages with the script. `smoke/published-site.mjs` loads the staged layout in a browser and requires every file but the page to come from the fingerprinted folder with no failed request.

## Act

- Done as above. Checked by breaking the atlas address: the new smoke fails.

## Not done

- The previous release's folder is not kept. A browser holding the old page without all of its files gets missing files until it reloads.
- The page itself is still cached for about ten minutes; Pages gives no control over that.
