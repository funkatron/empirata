// Which browser a smoke test drives.
//
// EMPIRATA_SMOKE_ENGINE=chromium|webkit overrides a smoke's default engine. Pull requests run on Chromium
// (the engine the cloud agent sessions also have); a small WebKit job on main stands in for iPad Safari.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH points Chromium at a preinstalled binary.
const playwright=await import(process.env.EMPIRATA_PLAYWRIGHT_MODULE??'playwright');

export function smokeEngine(fallback) {
  const engine=(process.env.EMPIRATA_SMOKE_ENGINE??fallback).trim();
  if(engine!=='chromium'&&engine!=='webkit')throw new Error(`EMPIRATA_SMOKE_ENGINE must be chromium or webkit, not "${engine}"`);
  return engine;
}

/** Launch the smoke's browser: `fallback` unless EMPIRATA_SMOKE_ENGINE says otherwise. */
export async function launchSmokeBrowser(fallback,options={headless:true}) {
  const engine=smokeEngine(fallback);
  const executablePath=engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined;
  return skipFirstVisit(await playwright[engine].launch(executablePath?{...options,executablePath}:options));
}

/** The storage key that marks a device as visited (src/ui/game-menu.ts WELCOMED_KEY). */
const WELCOMED_KEY='empirata.welcomed';
const unpatched=new WeakMap();

/**
 * Pages and contexts from `browser` start as a returning visitor, so the Game menu does not open by itself
 * on a fresh page and cover what a smoke is testing. `firstVisitPage` opens a page without this.
 */
export function skipFirstVisit(browser) {
  if(unpatched.has(browser))return browser;
  const newPage=browser.newPage.bind(browser),newContext=browser.newContext.bind(browser);
  unpatched.set(browser,newContext);
  const visited=key=>{try{localStorage.setItem(key,'1');}catch{/* the page keeps nothing */}};
  browser.newPage=async(...args)=>{const page=await newPage(...args);await page.addInitScript(visited,WELCOMED_KEY);return page;};
  browser.newContext=async(...args)=>{const context=await newContext(...args);await context.addInitScript(visited,WELCOMED_KEY);return context;};
  return browser;
}

/** A page from `browser` as a first-time visitor would open it, in a context of its own that closes with it. */
export async function firstVisitPage(browser,options) {
  // Browser.newPage makes its context through newContext, so this goes around the patched one.
  const context=await (unpatched.get(browser)??browser.newContext.bind(browser))(options);
  const page=await context.newPage();
  page.on('close',()=>{void context.close();});
  return page;
}

/**
 * Wait until `check(arg)`, run in the page, resolves truthy. Use this for an async check: `page.waitForFunction`
 * takes the promise an async function returns as truthy and stops waiting at once.
 */
export async function waitForAsync(page,check,arg,{timeout=30_000,interval=50,what='the page'}={}) {
  const end=Date.now()+timeout;
  while(!(await page.evaluate(check,arg))){
    if(Date.now()>end)throw new Error(`timed out after ${timeout} ms waiting for ${what}`);
    await page.waitForTimeout(interval);
  }
}

/**
 * With the Game menu open, show its Lab tab: turns on Show lab tools in Settings first when it is off,
 * the way a player would.
 */
export async function openLab(page) {
  if(await page.locator('#gameTabLab').isHidden()){
    await page.locator('#gameTabSettings').click();
    await page.locator('#showLabTools').check();
  }
  await page.locator('#gameTabLab').click();
  await page.locator('#gamePanelLab').waitFor({state:'visible'});
}

/**
 * Stands in for AudioContext and counts every source that is started (`window.soundStarts`).
 * Pass to `context.addInitScript`: tests assert that sounds were scheduled, not how they sound.
 */
export function fakeAudio(){
  window.soundStarts=0;
  // Like Safari: sound starts asleep, and resume() works only from the end of a tap, a click or a key press,
  // never from a finger touching down.
  const WAKING=new Set(['pointerup','touchend','click','keydown','mouseup']);
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(next){return next;},gain:param(),frequency:param(),type:'',buffer:null,loop:false,start(){window.soundStarts++;},stop(){}});
  window.AudioContext=class{
    constructor(){this.currentTime=0;this.state='suspended';this.sampleRate=8000;this.destination=node();}
    createGain(){return node();}createBiquadFilter(){return node();}createOscillator(){return node();}createBufferSource(){return node();}
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length),duration:1};}
    resume(){
      if(!WAKING.has(window.event?.type))return Promise.reject(new Error('not allowed outside a gesture'));
      this.state='running';return Promise.resolve();
    }
  };
}
