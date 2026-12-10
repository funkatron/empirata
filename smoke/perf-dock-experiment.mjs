// Throwaway experiment (never merged): time a 100-round CvC advance in WebKit under layout variants.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {webkit}=await import('playwright');
const roots={new:fileURLToPath(new URL('../dist/',import.meta.url)),old:'/tmp/old/dist/'};
let root=roots.new;
const server=createServer(async(req,res)=>{try{const r=new URL(req.url??'/','http://x').pathname;const p=resolve(root,'.'+(r==='/'?'/index.html':r));if(!p.startsWith(root.endsWith(sep)?root:root+sep))throw 0;res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[extname(p)]??'application/octet-stream');res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(d=>server.listen(0,'127.0.0.1',d));
const browser=await webkit.launch({headless:true});
const variants={new:{},old:{}};
for(const round of [1,2]){
  for(const [name,v] of Object.entries(variants)){
    root=roots[name];
    const page=await browser.newPage({viewport:{width:1024,height:1366}});
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    await page.locator('#gameMenu').click();
    if(!(await page.locator('#testScenariosMenu').evaluate(el=>el.open)))await page.locator('#testScenariosMenu > summary').click();
    await page.locator('#aiVsAiGame').scrollIntoViewIfNeeded();await page.locator('#aiVsAiGame').click();
    await page.waitForFunction(()=>document.querySelector('#round').textContent==='1');
    if(v.css)await page.addStyleTag({content:v.css});
    if(v.js)await page.evaluate(v.js);
    await page.waitForTimeout(300);
    const times=[];
    for(const count of [1,10,50,100]){
      const before=Number(await page.locator('#round').textContent());
      await page.locator('#roundSpeed').selectOption(String(count));
      const t0=Date.now();
      await page.locator('#advanceRounds').click();
      await page.waitForFunction(e=>document.querySelector('#round').textContent===String(e)&&document.querySelector('#mapBusy').hidden,before+count,{timeout:180000});
      times.push(Date.now()-t0);
    }
    const reports=await page.evaluate(()=>({nodes:document.querySelectorAll('#events *').length,events:document.querySelectorAll('#events .report').length}));
    console.log(`TIMING pass${round} ${name.padEnd(22)} batches ${times.join(' / ')} ms  reports=${reports.events} nodes=${reports.nodes} body="${await page.evaluate(()=>document.body.className)}"`);
    await page.close();
  }
}
await browser.close();server.close();
