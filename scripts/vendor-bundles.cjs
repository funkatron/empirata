// Third-party browser code the app imports by package name, bundled with esbuild.
// dist/ serves it as an ES module through the import map in index.html; the single-file
// build (build-single-file.cjs) embeds the CommonJS form in its module registry.
const esbuild = require('esbuild');

const VENDOR = {'intl-messageformat': 'vendor/intl-messageformat.js'};

function bundle(packageName, format) {
  const result = esbuild.buildSync({
    entryPoints: [packageName], bundle: true, write: false, minify: true,
    format, platform: 'browser', target: 'es2022', legalComments: 'inline',
  });
  return result.outputFiles[0].text;
}
module.exports = {VENDOR, bundle};
