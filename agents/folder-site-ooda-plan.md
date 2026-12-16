# Publish the site as a folder: OODA plan

## Observe

- GitHub Pages published one file, `index.html`, built by `scripts/build-single-file.cjs` with all scripts, styles, art and fonts embedded.
- Edward asked whether the single file was needed, then chose: publish the folder and drop the single file.
- `npm run build` already writes a complete multi-file site to `dist/`, and every browser smoke already runs against it.

## Orient

- The site lives at `/empirata/`, so every address must be relative. All were; nothing checked it.
- Four smokes ran after the single-file build. Two (`observer-batching`, `cvc-autoplay-classic`) read `dist/ui/main.js` and never needed the single file. `bundle.mjs` asserted embedding (data URLs, module registry). `ui-load.mjs` fell back to the root file.
- Without a bundler, files are not fingerprinted. Pages caches for about ten minutes, so a browser can briefly mix versions after a release.

## Decide

- Deploy `dist/` as built and tested.
- Delete the single-file script and the root `index.html` ignore rule.
- Rewrite the embedding assertions as their folder equivalents, and add one scan: every `src`, `href`, import-map target, CSS `url()` and module import in `dist/` resolves to a published file by a relative address.
- Accept the short mixed-version window; record it.

## Act

- Workflow, script removal, smokes, README, test strategy.
- Checked by hand: the folder served under `/empirata/` in Chromium loads with no failed requests, fonts load, a turn plays.
- Mutation: an absolute stylesheet address and a deleted font both fail the new checks.

## Not done

- No fingerprinted file names or service worker, so the mixed-version window remains.
- No offline single-file download.
