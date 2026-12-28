/** Rev 7 floating panels: Selection, Reports and Overview over the map.
 *
 * The bottom-bar toggles (`.tog[data-panel]`) and each panel's Close button set whether a panel is open;
 * `aria-pressed` on the toggle is the one record of that state. Wide layouts let every panel open at once,
 * each in its own corner. Narrow layouts (the same breakpoint as the CSS) show one panel at a time, so opening
 * one closes the others. Open panels are remembered per browser.
 *
 * Dock rule (one fixed rule, no per-panel choice): from 1024 px wide, Overview and Reports dock in a column at the
 * left of the map whenever either is open (`body.docked`). Hide dock closes both, so the toggles stay truthful.
 */
const STORAGE_KEY='empirata.panels';
/** Keep in step with `@media(max-width:699px)` in styles.css. */
const NARROW_QUERY='(max-width: 699px)';
/** Keep in step with the dock width rule; `body.docked` drives the dock styles in styles.css. */
const DOCK_QUERY='(min-width: 1024px)';
const DOCKED=['overviewCard','reportsCard'];
/** Narrow layouts keep the first open panel in this order. */
const PRIORITY=['selectionCard','reportsCard','overviewCard'];

type OpenState=Record<string,boolean>;

function toggles():HTMLButtonElement[]{
  return Array.from(document.querySelectorAll<HTMLButtonElement>('.bottombar .tog[data-panel]'));
}
function toggleFor(id:string):HTMLButtonElement|null{
  return toggles().find(button=>button.dataset.panel===id)??null;
}
function readStored():OpenState|null{
  try{
    const raw=localStorage.getItem(STORAGE_KEY);
    const parsed:unknown=raw?JSON.parse(raw):null;
    return parsed&&typeof parsed==='object'?parsed as OpenState:null;
  }catch{return null;}
}
function store():void{
  const state:OpenState={};
  for(const button of toggles())state[button.dataset.panel!]=button.getAttribute('aria-pressed')==='true';
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch{/* storage unavailable */}
}

/** Show a fade on each edge of a panel body where content is scrolled out of view. */
function syncFade(panel:HTMLElement):void{
  const body=panel.querySelector<HTMLElement>('.panel-body');
  if(!body)return;
  const above=body.scrollTop>1;
  const below=body.scrollTop+body.clientHeight<body.scrollHeight-1;
  panel.classList.toggle('more-above',above);
  panel.classList.toggle('more-below',below);
}

/** Dock Overview and Reports on wide layouts while either is open. */
function syncDock():void{
  const docked=matchMedia(DOCK_QUERY).matches&&DOCKED.some(isPanelOpen);
  document.body.classList.toggle('docked',docked);
}

function apply(id:string,open:boolean):void{
  const panel=document.getElementById(id);
  toggleFor(id)?.setAttribute('aria-pressed',String(open));
  syncDock();
  if(!panel)return;
  panel.hidden=!open;
  if(open)syncFade(panel);
}

export function setPanelOpen(id:string,open:boolean):void{
  if(open&&matchMedia(NARROW_QUERY).matches){
    for(const other of PRIORITY)if(other!==id)apply(other,false);
  }
  apply(id,open);
  store();
}

export function isPanelOpen(id:string):boolean{
  return toggleFor(id)?.getAttribute('aria-pressed')==='true';
}

/** On narrow layouts a panel covers the map: close it when the next tap belongs on the map. */
export function uncoverMap():void{
  if(matchMedia(NARROW_QUERY).matches)for(const id of PRIORITY)if(isPanelOpen(id))setPanelOpen(id,false);
}

/** Narrow layouts keep only the highest-priority open panel. */
function enforceNarrow():void{
  if(!matchMedia(NARROW_QUERY).matches)return;
  const keep=PRIORITY.find(isPanelOpen);
  for(const id of PRIORITY)if(id!==keep)apply(id,false);
}

export function initPanels():void{
  const narrow=matchMedia(NARROW_QUERY);
  const stored=readStored();
  // First visit: wide layouts open every panel; narrow layouts show the map with every panel closed.
  for(const id of PRIORITY)apply(id,stored?stored[id]===true:!narrow.matches);
  enforceNarrow();
  narrow.addEventListener('change',()=>{enforceNarrow();store();});
  matchMedia(DOCK_QUERY).addEventListener('change',syncDock);
  document.getElementById('hideDock')?.addEventListener('click',()=>{
    for(const id of DOCKED)setPanelOpen(id,false);
    toggleFor('reportsCard')?.focus();
  });

  for(const button of toggles())button.addEventListener('click',()=>setPanelOpen(button.dataset.panel!,!isPanelOpen(button.dataset.panel!)));
  document.querySelectorAll<HTMLButtonElement>('.panel-close[data-panel]').forEach(button=>button.addEventListener('click',()=>{
    const id=button.dataset.panel!;
    setPanelOpen(id,false);
    toggleFor(id)?.focus();
  }));

  const panels=Array.from(document.querySelectorAll<HTMLElement>('.panels .panel'));
  const pending=new Set<HTMLElement>();
  let frame=0;
  const schedule=(panel:HTMLElement)=>{
    pending.add(panel);
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;for(const p of pending)syncFade(p);pending.clear();});
  };
  const resized=new ResizeObserver(entries=>{for(const entry of entries){const panel=(entry.target as HTMLElement).closest('.panel') as HTMLElement|null;if(panel)schedule(panel);}});
  for(const panel of panels){
    const body=panel.querySelector<HTMLElement>('.panel-body');
    if(!body)continue;
    body.addEventListener('scroll',()=>schedule(panel),{passive:true});
    resized.observe(body);
    new MutationObserver(()=>schedule(panel)).observe(body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});
    syncFade(panel);
  }
}
