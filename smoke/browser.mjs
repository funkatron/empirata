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
  return playwright[engine].launch(executablePath?{...options,executablePath}:options);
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
