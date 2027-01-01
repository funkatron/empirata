// Makes the painted terrain's texture files in public/terrain/. Run by hand after changing the colors or the
// noise, and commit the files: npm run build && node scripts/build-terrain-textures.mjs
// A browser does the WebP encoding, so that the project needs no image library.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH points Chromium at a preinstalled binary.
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {TEXTURE_SIZE,terrainTextureSource} from './terrain-texture-source.mjs';

const QUALITY=.75;
const folder=new URL('../public/terrain/',import.meta.url);

/** Runs in the page: base64 RGBA in, base64 WebP out. */
async function encode({base64,size,quality}){
  const pixels=Uint8ClampedArray.from(atob(base64),c=>c.charCodeAt(0));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  canvas.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0);
  const blob=await new Promise(done=>canvas.toBlob(done,'image/webp',quality));
  if(blob?.type!=='image/webp')throw new Error('This browser cannot write WebP.');
  const address=await new Promise(done=>{
    const reader=new FileReader();
    reader.onload=()=>done(reader.result);reader.readAsDataURL(blob);
  });
  return address.slice(address.indexOf(',')+1);
}

const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const browser=await chromium.launch(executablePath?{executablePath}:{});
try{
  const page=await browser.newPage();
  mkdirSync(folder,{recursive:true});
  for(const [name,pixels] of Object.entries(terrainTextureSource())){
    const base64=await page.evaluate(encode,{base64:Buffer.from(pixels).toString('base64'),size:TEXTURE_SIZE,quality:QUALITY});
    const file=Buffer.from(base64,'base64');
    writeFileSync(new URL(`${name}.webp`,folder),file);
    console.log(`public/terrain/${name}.webp: ${Math.round(file.length/1024)} KB`);
  }
}finally{await browser.close();}
