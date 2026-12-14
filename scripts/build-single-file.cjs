const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {VENDOR, bundle} = require('./vendor-bundles.cjs');
const root = path.resolve(__dirname, '..');
const walk = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(ent => ent.isDirectory()?walk(path.join(dir,ent.name)):[path.join(dir,ent.name)]);
let registry = '';
for (const filename of walk(path.join(root,'src')).filter(f=>f.endsWith('.ts')).sort()) {
  const id=path.relative(path.join(root,'src'),filename).replace(/\\/g,'/').replace(/\.ts$/,'.js');
  const js=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  registry+=`__modules[${JSON.stringify(id)}] = function(module, exports, require) {\n${js}\n};\n`;
}
// Packages the app imports by name are bundled in under their vendor path.
for (const [name, id] of Object.entries(VENDOR)) {
  registry+=`__modules[${JSON.stringify(id)}] = function(module, exports, require) {\n${bundle(name,'cjs')}\n};\n`;
}
const vendorIds=JSON.stringify(VENDOR);
// Pages publishes only index.html. Embed the atlas so the standalone renderer
// never requests a missing external terrain asset.
const atlasSvg=fs.readFileSync(path.join(root,'public/terrain-atlas.svg'));
const atlasDataUrl='data:image/svg+xml;base64,'+atlasSvg.toString('base64');
const atlasAssignment="atlas.src = './terrain-atlas.svg';";
if (!registry.includes(atlasAssignment)) throw new Error('Terrain atlas assignment not found in bundle');
registry=registry.replace(atlasAssignment,'atlas.src = '+JSON.stringify(atlasDataUrl)+';');
const loader=`\n(()=>{\n'use strict';\nconst __modules=Object.create(null);\nconst __cache=Object.create(null);\nconst __vendor=${vendorIds};\n${registry}\nfunction __load(id){\n if(Object.hasOwn(__cache,id))return __cache[id].exports;\n const factory=__modules[id];if(!factory)throw new Error('Missing Empirata module: '+id);\n const module={exports:{}};__cache[id]=module;\n factory(module,module.exports,(request)=>{\n   if(Object.hasOwn(__vendor,request))return __load(__vendor[request]);\n   if(!request.startsWith('.'))throw new Error('Unexpected external module: '+request);\n   const parts=id.split('/');parts.pop();\n   for(const part of request.split('/')){if(part==='.'||part==='')continue;if(part==='..')parts.pop();else parts.push(part)}\n   return __load(parts.join('/'));\n });\n return module.exports;\n}\n__load('ui/main.js');\n})();\n`;
let html=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
const portraits=fs.readFileSync(path.join(root,'dist/unit-portraits.webp'));
let css=fs.readFileSync(path.join(root,'dist/styles.css'),'utf8')
  .replace('./unit-portraits.webp','data:image/webp;base64,'+portraits.toString('base64'));
const places=fs.readFileSync(path.join(root,'dist/city-port-portraits.jpg'));
css=css.replace('./city-port-portraits.jpg','data:image/jpeg;base64,'+places.toString('base64'));
for(const faction of ['blue','red']){
  const asset=fs.readFileSync(path.join(root,`dist/unit-portraits-${faction}.webp`));
  css=css.replace(`./unit-portraits-${faction}.webp`,'data:image/webp;base64,'+asset.toString('base64'));
}
for(const name of ['Iosevka-Regular','Iosevka-Bold','IosevkaEtoile-Regular','IosevkaEtoile-Bold']){
  const ref=`./fonts/${name}.woff2`;
  if(!css.includes(ref))throw new Error('Font reference not found: '+ref);
  css=css.replace(ref,'data:font/woff2;base64,'+fs.readFileSync(path.join(root,'dist/fonts',name+'.woff2')).toString('base64'));
}
// The OFL requires the notice to travel with the embedded fonts.
css='/*\n'+fs.readFileSync(path.join(root,'dist/fonts/OFL.txt'),'utf8')+'\n*/\n'+css;
html=html.replace('<link rel="stylesheet" href="./styles.css"/>',`<style>\n${css}\n</style>`);
html=html.replace(/<script type="importmap">[^<]*<\/script>/,'');
html=html.replace('<script type="module" src="./ui/main.js"></script>',()=>`<script>\n${loader.replaceAll('</script','<\\/script')}\n</script>`);
if (html.includes('src="./ui/main.js"') || html.includes('href="./styles.css"') || html.includes('importmap'))throw new Error('Some imports were not embedded');
fs.writeFileSync(path.join(root,'index.html'),html);
console.log('Wrote single-file HTML: ',Buffer.byteLength(html),'bytes');
