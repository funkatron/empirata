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
