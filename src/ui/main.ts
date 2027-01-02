import {clampCameraAxis,clampTileSize,fitRegion,fitTileSize,isOverviewTileScale,zoomCameraAxis,zoomInForMapTap,zoomedTileSize} from './camera.js';
import {
  exceedsPanThreshold,
  panCamera,
  pinchFrame,
  pinchGestureSample,
  pinchWorldAnchor,
  exceedsZoomThreshold,
  wheelZoomSteps,
  shouldBeginPinch,
  shouldEmitTap,
  shouldSuppressMultiTouch,
} from './gestures.js';
import {refreshShouldInvalidateKnowledgeLayer} from './observer-map.js';
import {createRenderer} from './render.js';
import type {RenderParams} from './render.js';
import {endgameModal} from './endgame.js';
import {matchStatsHtml} from './match-stats.js';
import {shipListHtml} from './ship-list.js';
import {warReportHtml} from './war-report.js';
import {computerOpponent,readRecord,recordWar,serviceRecordHtml,warFor} from './service-record.js';
import {boxBounds,groupBlock,unitsInBox,type GroupBox} from './group.js';
import {replayFrames,type ReplayFrame} from './attack-replay.js';
import {drawUnit} from './map-art.js';
import {drawnForm} from './symbol-form.js';
import {seatSoundCues,soundCues,type SeatMoment} from './sound-cues.js';
import {playCues,setSoundSettings,soundSettings,unlockSoundOnFirstGesture} from './sound.js';
import {resignModal} from './resign.js';
import {combatSites,referenceTarget,reportsHtml} from './reports.js';
import {uiLocale} from './locale.js';
import {selectKey,t,translatePage} from './text.js';
import type {UiKey} from '../i18n/catalog.js';
import {initPanels,isPanelOpen,setPanelOpen,uncoverMap} from './panels.js';
import {parsePick,stackPickerHtml,type StackPick} from './stack-picker.js';
import {helpHtml,topicForPanel,type HelpTopic} from './help.js';
import {attackCardHtml,directionRingHtml,placeTargetCard,ringRadius,targetCardHtml,turnsToReach} from './target-card.js';
import {cityOdds,unitOdds} from './attack-odds.js';
import {attackTargets,heldBack,cityHeading,ownedUnitHtml,typeName,unitHeading,knownUnitName,ownerName,selectedUnitBlock,selectedCityBlock,spectatorUnitBlock,spectatorCityBlock,text,unitsInCity,type DiscardedProduction} from './inspector-panel.js';
import {matchLeftTitle,matchesLeftHtml,parseMatchLeftAction} from './matches-left.js';
import {CURRENT_ROW,SAVED_GAMES_CAP,savedMenuId,cleanSavedName,displayTitle,newSlotId,parseSavedAction,removeSavedGame,renameSavedGame,savedGameTitle,savedGamesCount,savedGamesHtml,shouldKeep,upsertSavedGame} from './saved-games.js';
import {initGameTabs,initLabTools,initLanguageMenu,firstVisit,storeWelcomed,applyAiPolicyToMenu,applyRecipeToMenu,showRecipeInMenu,shownFromEllipse,currentGameNote,currentMenuRecipe,layoutChoice,opponentChoice,readCampaignAiPolicy,roundLimitChoice,seedSource,setLayoutChoice,showGameTab,syncCampaignSeedControls,syncMoreOptionsSummary} from './game-menu.js';
import {endTurn,labRoundSteps,exportSave,getPlayerView,getWorldView,warFacts,importSave,loadLocal,makeRulesLab,makeCloseQuartersLab,makeAiInvasionLab,makeAiVsAiLab,makeAiVsAiSkirmishLab,makeCampaignMap,mergeSpectatorPlayerViews,
  listSavedGames,loadSavedGame,setMoveTracer,writeSavedGames,exportAutosave,moveUnit,disembarkArmy,launchFighter,loadShip,unloadShip,nameShip,orderGroup,runMoveToOrders,saveLocally,selectProduction,setOrder,goHomeTarget,setFlightPath,
  combatEfficiency,cityName,factionName,localUnitName,requiredProductionTurns,gameOutcome,shownRound,readableEvent,movementAllowance,
  formatMapSeedLine,mapRecipeFromCampaign,parseMapRecipe,randomCampaignSeed,serializeMapRecipe,parseCampaignSeed,
  isCampaignLayout,isCityDensity,PLAY_ALGORITHM,playRecipe,wasEllipse,isMapSize,classicResignPendingFor,respondClassicResign,hasBlockingClassicResign,resolveAiPolicy,unitOrderGoals,unitOrderPath,isCoastal,tinyRegionBounds} from '../engine/index.js';
import type {AiPolicy,CampaignLayout,CampaignMode,City,CityDensity,Coord,FactionId,Game,GameEvent,MapRecipe,MapSize,SavedGameMeta,Unit,UnitType,PlayerView} from '../engine/index.js';
import {attachLiveMatch} from '../multiplayer/multiplayer-match-page.js';
import type {LiveMatch,LiveStatus,MatchCommand} from '../multiplayer/multiplayer-match-page.js';
import {MARK,ownerColor} from './palette.js';
import {cursorKeyDelta,cursorStart,describeCell,moveCursor} from './map-cursor.js';
import {lineIcon} from './icons.js';
import {undoButtonLabel,undoClearedBy,type UndoCleared} from './undo-state.js';
import {endTurnGraceMs} from './end-turn-grace.js';
import {escortCandidates as escortCandidatesOf} from './pick-dim.js';
import type {LineIconName} from './icons.js';

const el=(id:string)=>document.getElementById(id)!;
const canvas=el('map') as HTMLCanvasElement;
const context=canvas.getContext('2d');
if(!context)throw new Error('Canvas 2D is unavailable.');
const ctx=context;
const renderer=createRenderer(canvas,ctx);
const resultModal=endgameModal(el('endgameDialog') as HTMLDialogElement,el('endgameTitle'),el('endgameDetail'),el('endgameInspect') as HTMLButtonElement,canvas);
const resignOffer=resignModal(
  el('resignDialog') as HTMLDialogElement,
  el('resignAccept') as HTMLButtonElement,
  el('resignDecline') as HTMLButtonElement,
  el('resignTitle'),
  canvas,
  accept=>{
    if(liveMatch&&liveMatch.status()){
      void liveMatch.command({op:'respondResign',accept});
      return;
    }
    if(!dispatch(()=>respondClassicResign(game,accept),false,null))return;
    undoStack=[];undoCleared=null;syncUndoButton();
    uiMessage(t(accept?'notice.resign.accepted':'notice.resign.declined'));
  },
);
let game:Game=makeCloseQuartersLab();
let liveMatch:LiveMatch|null=null;
let focusedSeat=false;
let startedTurn='';
let observer:'blue'|'red'='blue';
let spectatorMode:'both'|'blue'|'red'='both';
// Observer-only preference; not part of game state or either AI's knowledge.
let revealSpectatorTerrain=true;
/** Whose map a finished game shows (manual pp. 52-53, View): the whole world, your own chart, or the opponent's. */
let finalMap:'world'|'own'|'opponent'='world';
/** The production map is showing: cities as what they build, no units. Selecting a unit ends it. */
let productionMap=false;
/** The box of a group order being given; no unit or city is selected meanwhile. */
let group:GroupBox|null=null;
let showSpectatorOrderGoals=true;
let pathOverlayKey='';
let pathOverlay:Coord[]|null=null;
// Every shown unit's route while order destinations are on: one search per unit when its round, square or order changes.
const unitPathCache=new Map<string,{key:string;path:Coord[]|null}>();
let unitPathCacheGame:object|null=null;
let pathsDrawn=0;
let playback:ReturnType<typeof setTimeout>|null=null;
let playbackGeneration=0,roundsPerAdvance=1;
// Computer vs computer: the squares each unit stepped through in the round being worked, and in the last finished round.
let roundTrailsBuilding=new Map<string,Coord[]>();
// The last TRAIL_ROUNDS finished rounds, oldest first. They belong to `lastRoundTrailsGame`; once the game changes
// any other way (Undo, Load, a new game), they are dropped.
const TRAIL_ROUNDS=3;
let recentTrails:Array<Map<string,Coord[]>>=[];
let lastRoundTrailsGame:object|null=null;
let trailsDrawn=0;
function recordTrailStep(id:string,from:Coord,to:Coord):void {
  const trail=roundTrailsBuilding.get(id);
  if(!trail){roundTrailsBuilding.set(id,[from,to]);return;}
  const last=trail[trail.length-1]!;
  if(last.x!==from.x||last.y!==from.y)trail.push(from);
  trail.push(to);
}
let observerRefreshPending=false;
/** The round being computed, in steps. `game` changes only when it finishes, so dropping it loses nothing. */
let openRound:Generator<number,Game>|null=null;
/** How long one slice of a computer round may hold the page before it yields to drawing and input. */
const ROUND_SLICE_MS=12;
/** The computer's round in a game with a human, while it is being worked out; null otherwise. */
let computerTurn:Generator<number,Game>|null=null;
/** A round opens on a blue turn; this repairs a game that was left on another side's turn. */
function normalizeSpectatorPlaybackTurn():void {
  if(game.scenario!=='ai-vs-ai'||gameOutcome(game).state==='finished'||game.active==='blue')return;
  for(let i=0;i<8&&game.active!=='blue';i++){
    try{game=endTurn(game);}catch{break;}
  }
}
/** The side the map is drawn for: your seat in a live match, otherwise the side being viewed (Blue when both). */
function viewerFaction():FactionId {
  return finalMap==='opponent'&&finishedGame()?otherSide(playerFaction()):playerFaction();
}
const otherSide=(side:FactionId):'blue'|'red'=>side==='red'?'blue':'red';
/** The finished game a person has on screen, theirs or their live match's; null while it runs and when watching computers. */
function finishedGame():Game|null {
  if(liveMatch&&seated())return liveMatch.status()?.final??null;
  return game.scenario!=='ai-vs-ai'&&gameOutcome(game).state==='finished'?game:null;
}
/** A finished game as the Map shows choice has it. */
function finalView(finished:Game):PlayerView {
  const you=playerFaction();
  if(finalMap==='world')return getWorldView(finished,you);
  return getPlayerView(finished,finalMap==='own'?you:otherSide(you));
}
/** The side of the person at this screen. */
function playerFaction():FactionId {
  const seat=liveMatch?.status();
  if(seat)return seat.you;
  return spectatorMode==='red'?'red':'blue';
}
function spectatorView():PlayerView {
  if(game.scenario==='ai-vs-ai'&&spectatorMode==='both'){
    return mergeSpectatorPlayerViews(getPlayerView(game,'blue'),getPlayerView(game,'red'));
  }
  const finished=finishedGame();
  if(finished)return finalView(finished);
  const faction=spectatorMode==='red'?'red':'blue';
  return getPlayerView(game,faction);
}
function flushObserverBatch():void {
  if(!observerRefreshPending)return;
  observerRefreshPending=false;
  refresh();
  void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
}
/** Drop the round being computed. Pause answers at once; the round is computed again, identically, on resume. */
function dropOpenLabRound():void {
  openRound=null;
  normalizeSpectatorPlaybackTurn();
}
let view:PlayerView=spectatorView();
let selectedUnit:string|null='u1',selectedCity:string|null=null;
let spectatorContact:string|null=null,spectatorCity:string|null=null;
let tileSize=30,cameraX=0,cameraY=0;
let down:{id:number;x:number;y:number;cameraX:number;cameraY:number;moved:boolean}|null=null;
const touches=new Map<number,{x:number;y:number}>();
let pinch:{distance:number;scale:number;worldX:number;worldY:number;zooming:boolean}|null=null;
let suppressTap=false;
/** The mouse pointer or a hovering pen in client pixels while it is over the map, else null. Zooming keeps the square under it in place. */
let mapPointer:{x:number;y:number}|null=null;
let hydrated=false;
type OrderModeKind='move-to'|'patrol'|'go-direction'|'escort'|'attack';
/** A visible, cancellable order mode: first tap previews, second tap (or Confirm) commits. */
let orderMode:{kind:OrderModeKind;unitId:string;target:Coord|null}|null=null;
/** Keyboard map cursor (plan 5.2 step C): the square Enter acts on. Null until Shift+arrow is pressed. */
let mapCursor:Coord|null=null;
const ORDER_LABEL_KEY:Record<OrderModeKind,UiKey>={'move-to':'orderMode.moveTo','patrol':'orderMode.patrol','go-direction':'orderMode.goDirection','escort':'orderMode.escort','attack':'orderMode.attack'};
const orderLabel=(kind:OrderModeKind)=>t(ORDER_LABEL_KEY[kind]);
/** Status-line prompts while choosing a target. The last two words are joined so neither stands alone. */
const ORDER_PROMPT:Record<OrderModeKind,UiKey>={
  'move-to':'orderMode.prompt.moveTo',
  'patrol':'orderMode.prompt.patrol',
  'go-direction':'orderMode.prompt.goDirection',
  'escort':'orderMode.prompt.escort',
  'attack':'orderMode.prompt.attack',
};
let lastInspectorKey='';
/** Undo history for this turn's player actions. Cleared by any random draw (combat) or round change. */
/** `discarded`: what a production switch threw away, shown in Selection with an Undo button. */
type UndoEntry={game:Game;label:string;selectedUnit:string|null;selectedCity:string|null;discarded?:DiscardedProduction&{cityId:string}};
let undoStack:UndoEntry[]=[];
/** Why the last action emptied Undo, for the button's label; null once something can be undone again. */
let undoCleared:UndoCleared=null;
/** The game a New game / scenario start replaced, restorable with Undo until the next action. */
let replacedGame:UndoEntry|null=null;
/** Saved games index (newest first) and the slot the current game came from, if any. */
let savedIndex:SavedGameMeta[]=[];
let currentSlot:string|null=null;
let replacedSlot:string|null=null;
let confirmDeleteSlot:string|null=null;
let confirmDeleteTimer:ReturnType<typeof setTimeout>|null=null;
/** The Saved games row showing its name field: a slot id, CURRENT_ROW, or null. */
let renamingSlot:string|null=null;
/** The Saved games row whose ⋯ menu is open: a slot id, CURRENT_ROW, or null. */
let savedMenu:string|null=null;
let savedWrite:Promise<void>=Promise.resolve();
const CURRENT_SLOT_KEY='empirata.currentSlot';
/** Combat reported from this event id onward is marked on the map. */
let combatMarkersSince=Number.MAX_SAFE_INTEGER;
let lastEventsKey='';
/** Per-viewer display preference; never part of the game or its save. */
const LAB_MESSAGES_KEY='empirata.labMessages';
let showLabMessages=false;
try{showLabMessages=localStorage.getItem(LAB_MESSAGES_KEY)==='1';}catch{/* storage unavailable */}
const stackDialog=el('stackDialog') as HTMLDialogElement;
const gameMenuDialog=el('gameMenuDialog') as HTMLDialogElement;
/** The End turn slot shows the turn state when End turn does not apply. `title` is the full sentence. */
function showTurnSlot(html:string,title:string,icon:LineIconName='waiting'):void {
  const slot=el('turnStatus');
  slot.innerHTML=lineIcon(icon)+html;
  slot.title=title;
  slot.setAttribute('aria-label',title);
}
function clearTurnSlot():void {
  const slot=el('turnStatus');
  slot.textContent='';slot.removeAttribute('title');slot.removeAttribute('aria-label');
}
function playerTurnHtml(faction:'blue'|'red'):string {
  return t('turn.header',{whose:`<b class="pl pl-${faction}">${t('turn.possessive',{faction})}</b>`});
}
function setEndTurnCount(count:number|null):void {
  const badge=el('endTurnCount');
  badge.textContent=count?String(count):'';
  if(count)badge.setAttribute('aria-label',t('endTurn.awaiting',{count}));else badge.removeAttribute('aria-label');
}

/** Next N in the bottom bar. The count keeps a reserved width, so the bar never shifts as it changes. */
function syncNextButton(units:number,cities:number,enabled:boolean):void {
  const button=el('nextUnit') as HTMLButtonElement;
  const total=enabled?units+cities:0;
  button.disabled=!total;
  el('nextCount').textContent=total?String(total):'';
  // The accessible name starts with the visible text ("Next 3"), so speech input can find the button.
  const label=total?t('next.label',{total,units,cities}):t('next.none');
  button.setAttribute('aria-label',label);
  button.title=t('next.title',{label});
}

let mapMessage='';
/** The status line shows one thing at a time, in one place: work in progress or a wait,
 * then order targeting, then the latest message. Only `hidden` and `textContent` are used
 * here, so the sliced playback smoke tests can run this code without a DOM. */
let activity:{title:string,detail:string,progress:{done:number,total:number}|null}|null=null;
let waiting:{title:string,detail:string}|null=null;
let targeting=false;
function syncStatusLine():void {
  const busy=activity??waiting;
  el('mapBusy').hidden=!busy;
  if(busy){
    el('mapBusyText').textContent=busy.title;
    el('mapBusyDetail').textContent=busy.detail;
    const meter=el('mapBusyMeter') as HTMLProgressElement;
    const progress=activity?.progress??null;
    meter.hidden=!progress;
    if(progress){meter.max=progress.total;meter.value=progress.done;}
  }
  el('orderBanner').hidden=!!busy||!targeting;
  el('statusMessage').hidden=!!busy||targeting||!el('toast').textContent;
}
function renderUiMessage():void {
  const message=liveMatch?.commandNotice()??mapMessage;
  const toast=el('toast');
  if(toast.textContent!==message)toast.textContent=message;
  syncStatusLine();
}
function uiMessage(message:string):void {
  mapMessage=message;
  renderUiMessage();
}
/** Processing the player waits for. With `progress`, the amount is known and a bar shows it;
 * without it, the spinner says the length is unknown. */
/** Replace an element's content only when it differs, so unchanged tables are not rebuilt on every refresh. */
const shownHtml=new WeakMap<HTMLElement,string>();
function setHtmlIfChanged(node:HTMLElement,html:string):void {
  if(shownHtml.get(node)===html)return;
  shownHtml.set(node,html);node.innerHTML=html;
}
function setMapActivity(title:string|null,detail='',progress:{done:number,total:number}|null=null):void {
  activity=title?{title,detail,progress}:null;
  syncStatusLine();
}
/** Observer playback progress shows in the strip, so the status line stays off the map while rounds run.
 * Like the status line, this uses only `hidden` and `textContent`. */
function setObserverProgress(title:string|null,detail=''):void {
  el('stripBusy').hidden=!title;
  el('stripBusyText').textContent=title??'';
  el('stripBusyDetail').textContent=title?detail:'';
}
/** A wait on someone else, such as the opponent in a live match. Activity takes precedence. */
function setWaiting(title:string|null,detail=''):void {
  waiting=title?{title,detail}:null;
  syncStatusLine();
}
function spectatorPhaseMessage(phaseIndex:number):string {
  if(game.scenario==='ai-vs-ai'){
    if(phaseIndex===0)return t('phase.blueComputer');
    if(phaseIndex===1)return t('phase.production');
    if(phaseIndex===2)return t('phase.redComputer');
    return t('phase.closing');
  }
  if(phaseIndex===0)return t('phase.production');
  if(phaseIndex===1)return t('phase.computer');
  return t('phase.closing');
}
function overlayUnitId():string|null {
  if(!watching())return selectedUnit;
  return spectatorContact??selectedUnit;
}
function clearOrderPath():void {
  pathOverlayKey='';
  pathOverlay=null;
  unitPathCache.clear();
}
function cachedUnitPath(unit:Unit):Coord[]|null {
  if(unitPathCacheGame!==game){unitPathCache.clear();unitPathCacheGame=game;}
  const key=`${game.round}|${unit.position.x},${unit.position.y}|${JSON.stringify(unit.order)}`;
  const hit=unitPathCache.get(unit.id);
  if(hit&&hit.key===key)return hit.path;
  const path=unitOrderPath(game,unit);
  unitPathCache.set(unit.id,{key,path});
  return path;
}
/** Live mode means holding a seat. A server that only answers leaves play local. */
function seated():boolean {
  return liveMatch?.holdsSeat()??false;
}
/** Two computers are on screen. In a match `game` is the local game kept for later, so its scenario says nothing about the match. */
function watching():boolean {
  return !seated()&&game.scenario==='ai-vs-ai';
}
function seatedNow():LiveStatus|null {
  if(!liveMatch)return null;
  return liveMatch.status();
}
/** The map is drawn from this chart too, many times for one view, so each view's chart is kept. */
const charts=new WeakMap<PlayerView,Game>();
/** A chart the inspector and reports can read. It has no hidden cities and no server tiles. */
function chartFor(playerView:PlayerView):Game {
  const known=charts.get(playerView);
  if(known)return known;
  const tiles=playerView.cells.map(cell=>{
    if(cell?.terrain==='sea')return 'sea' as const;
    return 'land' as const;
  });
  const cities:City[]=[];
  const seen=new Set<string>();
  for(const city of playerView.ownCities){
    cities.push(city);
    seen.add(city.id);
  }
  for(let index=0;index<playerView.cells.length;index++){
    const cell=playerView.cells[index];
    if(!cell?.city||seen.has(cell.city.id))continue;
    seen.add(cell.city.id);
    cities.push({
      id:cell.city.id,
      position:{x:index%playerView.width,y:Math.floor(index/playerView.width)},
      owner:cell.city.owner,
      production:null,
      progress:0,
      firstCycle:true,
    });
  }
  const chart={
    width:playerView.width,
    height:playerView.height,
    tiles,
    cities,
    round:playerView.round,
    scenario:'user-vs-computer' as const,
  };
  charts.set(playerView,chart as Game);
  return chart as Game;
}
function reportsGame():Game {
  const finished=finishedGame();
  if(finished)return finished;
  if(seatedNow())return chartFor(view);
  return game;
}
function pathForSelection():Coord[]|null {
  const seat=seatedNow();
  if(seat){
    if(!selectedUnit)return null;
    const found=seat.orderPaths.find(entry=>entry.unitId===selectedUnit);
    return found?found.path:null;
  }
  const id=overlayUnitId();
  if(!id)return null;
  const unit=game.units.find(u=>u.id===id&&!u.aboard);
  if(!unit)return null;
  const key=`${game.round}|${id}|${unit.position.x},${unit.position.y}|${JSON.stringify(unit.order)}`;
  if(key!==pathOverlayKey){pathOverlayKey=key;pathOverlay=unitOrderPath(game,unit);}
  return pathOverlay;
}
/** Where a unit went in a recent round: a thin solid line, under the dashed routes ahead. Age 0 is last round. */
function drawTrail(trail:Coord[],color:string,age=0):void {
  if(trail.length<2)return;
  trailsDrawn++;
  ctx.save();
  ctx.strokeStyle=color;
  ctx.globalAlpha=[.6,.32,.16][age]??.16;
  ctx.lineWidth=Math.max(1.5,tileSize*.05);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.setLineDash([]);
  ctx.beginPath();
  trail.forEach((p,i)=>{
    const x=p.x*tileSize-cameraX+tileSize/2,y=p.y*tileSize-cameraY+tileSize/2;
    if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  });
  ctx.stroke();
  ctx.restore();
}
/** A faint route is one of many drawn at once; the selected unit's route is drawn full strength on top. */
function drawPathOverlay(path:Coord[],color:string,faint=false):void {
  if(path.length<2)return;
  pathsDrawn++;
  ctx.save();
  ctx.strokeStyle=color;
  ctx.globalAlpha=faint?.65:.88;
  ctx.lineWidth=Math.max(faint?1.5:2,tileSize*(faint?.05:.08));
  ctx.setLineDash([Math.max(4,tileSize*.14),Math.max(3,tileSize*.1)]);
  ctx.beginPath();
  for(let i=0;i<path.length;i++){
    const p=path[i]!;
    const x=p.x*tileSize+tileSize/2-cameraX,y=p.y*tileSize+tileSize/2-cameraY;
    if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.stroke();
  ctx.restore();
}
/** Manual p. 40: each own flight path as a solid line with an arrowhead at the destination city. Faint unless one of its cities is selected. */
function drawFlightPaths(cities:readonly City[]):void {
  const byId=new Map(cities.map(c=>[c.id,c]));
  for(const city of cities){
    const target=city.flightPath?byId.get(city.flightPath):undefined;
    if(!target||!city.owner)continue;
    const x0=city.position.x*tileSize+tileSize/2-cameraX,y0=city.position.y*tileSize+tileSize/2-cameraY;
    const x1=target.position.x*tileSize+tileSize/2-cameraX,y1=target.position.y*tileSize+tileSize/2-cameraY;
    const length=Math.hypot(x1-x0,y1-y0);
    if(length<tileSize)continue;
    // Stop at the edge of the destination square so the arrowhead stays visible.
    const ux=(x1-x0)/length,uy=(y1-y0)/length,tipX=x1-ux*tileSize*.6,tipY=y1-uy*tileSize*.6;
    const head=Math.max(10,tileSize*.35);
    pathsDrawn++;
    ctx.save();
    ctx.strokeStyle=ctx.fillStyle=ownerColor(city.owner);
    // Faint and thin by default so many paths do not crowd a busy map; full strength for the selected city's paths.
    const focused=selectedCity===city.id||selectedCity===target.id;
    ctx.globalAlpha=focused?.9:.4;
    ctx.lineWidth=Math.max(focused?2:1.5,tileSize*(focused?.08:.05));
    ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(tipX-ux*head*.6,tipY-uy*head*.6);ctx.stroke();
    ctx.beginPath();ctx.moveTo(tipX,tipY);
    ctx.lineTo(tipX-ux*head-uy*head*.5,tipY-uy*head+ux*head*.5);
    ctx.lineTo(tipX-ux*head+uy*head*.5,tipY-uy*head-ux*head*.5);
    ctx.closePath();ctx.fill();
    ctx.restore();
  }
}
function drawGoalMarker(px:number,py:number,color:string,secondary=false):void {
  const cx=px+tileSize/2,cy=py+tileSize/2,r=tileSize*(secondary?.18:.24);
  ctx.save();
  ctx.strokeStyle=color;
  ctx.lineWidth=secondary?1.6:2.2;
  ctx.globalAlpha=secondary?.72:1;
  ctx.beginPath();
  ctx.moveTo(cx,cy-r);ctx.lineTo(cx+r,cy);ctx.lineTo(cx,cy+r);ctx.lineTo(cx-r,cy);
  ctx.closePath();ctx.stroke();
  ctx.restore();
}
/** Escort: a halo on each square holding a unit that can be escorted (rev 7 OrderEscort). */
function drawCandidate(pos:Coord):void {
  const px=pos.x*tileSize-cameraX,py=pos.y*tileSize-cameraY;
  if(px<-tileSize||py<-tileSize||px>canvas.clientWidth||py>canvas.clientHeight)return;
  const inset=1.5,r=Math.max(3,tileSize*.18);
  ctx.save();
  ctx.strokeStyle=MARK.candidate;ctx.lineWidth=3;ctx.globalAlpha=.85;
  ctx.beginPath();ctx.roundRect(px+inset,py+inset,tileSize-2*inset,tileSize-2*inset,r);ctx.stroke();
  ctx.restore();
}
/** Whether the map may show any unit's orders. A player sees only their own side's until the finished world is open to them. */
const showsAllOrders=():boolean=>watching()||finalMap==='world'&&finishedGame()!==null;
function paintOrderOverlays(displayUnits:Array<{id:string;owner:'blue'|'red'|'green'}>):void {
  pathsDrawn=0;trailsDrawn=0;
  const seat=seatedNow();
  if(seat){
    if(!showSpectatorOrderGoals)return;
    drawFlightPaths(view.ownCities);
    const path=pathForSelection();
    if(!path)return;
    const color=ownerColor(seat.you);
    drawPathOverlay(path,color);
    const end=path.at(-1);
    if(end)drawGoalMarker(end.x*tileSize-cameraX,end.y*tileSize-cameraY,color);
    return;
  }
  const goalsOn=showSpectatorOrderGoals;
  // The lab uses the same destinations toggle. Computer vs computer still draws the selected route when that toggle is off.
  if(game.scenario!=='ai-vs-ai'&&!goalsOn)return;
  const path=pathForSelection();
  const pathId=overlayUnitId();
  if(pathId&&game.scenario==='ai-vs-ai'&&lastRoundTrailsGame===game){
    // The selected unit only: with large armies, everyone's trails hid the map (Edward, 2026-12-28).
    // Only the watched side's own units: where an enemy went last round was not seen.
    const unit=view.ownUnits.find(own=>own.id===pathId&&!own.aboard);
    // Oldest first, so last round's line lies on top.
    if(unit)recentTrails.forEach((trails,i)=>{
      const trail=trails.get(unit.id);
      if(trail)drawTrail(trail,ownerColor(unit.owner),recentTrails.length-1-i);
    });
  }
  if(goalsOn)drawFlightPaths(view.ownCities);
  if(goalsOn){
    const own=new Set(view.ownUnits.map(unit=>unit.id));
    const ordered=showsAllOrders()?displayUnits:displayUnits.filter(seen=>own.has(seen.id));
    const shown=new Set(ordered.map(seen=>seen.id));
    for(const id of [...unitPathCache.keys()])if(!shown.has(id))unitPathCache.delete(id);
    for(const seen of ordered){
      const unit=game.units.find(u=>u.id===seen.id&&!u.aboard);
      if(!unit||unit.id===pathId)continue;
      const route=cachedUnitPath(unit);
      if(route)drawPathOverlay(route,ownerColor(unit.owner),true);
    }
    for(const seen of ordered){
      const unit=game.units.find(u=>u.id===seen.id&&!u.aboard);
      if(!unit)continue;
      const goals=unitOrderGoals(game,unit);
      const color=ownerColor(unit.owner);
      goals.forEach((goal,i)=>{
        if(i>0&&pathId===unit.id&&path?.at(-1)&&goal.x===path.at(-1)!.x&&goal.y===path.at(-1)!.y)return;
        drawGoalMarker(goal.x*tileSize-cameraX,goal.y*tileSize-cameraY,color,i>0);
      });
    }
  }
  if(path&&pathId){
    const owner=game.units.find(u=>u.id===pathId)?.owner??'blue';
    drawPathOverlay(path,ownerColor(owner));
    if(!goalsOn){
      const goals=unitOrderGoals(game,game.units.find(u=>u.id===pathId)!);
      const color=ownerColor(owner);
      goals.slice(0,1).forEach(g=>drawGoalMarker(g.x*tileSize-cameraX,g.y*tileSize-cameraY,color));
    }
  }
}
/** Player units still able to move that have no standing order or stopped beside a contact, units Unload woke aboard a ship included, then cities producing nothing. */
function awaitingItems():Array<{unit?:string;city?:string;position:Coord}> {
  if(finishedGame()||watching())return [];
  const units=view.ownUnits.filter(u=>(!u.aboard||u.wokenAboard)&&(u.order.kind==='none'||u.contactWatch?.stopped)&&movementAllowance(u)-u.spent>0)
    .map(u=>({unit:u.id,position:u.position}));
  const cities=view.ownCities.filter(c=>!c.production).map(c=>({city:c.id,position:c.position}));
  return [...units,...cities];
}
/** Rings End turn once nothing needs orders. The counts are on End turn and Next. */
function showOrderStatus(items:ReturnType<typeof awaitingItems>,yourTurn:boolean):void {
  const active=yourTurn&&!watching()&&!finishedGame();
  el('nextRound').classList.toggle('orders-done',active&&!items.length);
}
/** Selects the first unit, or else the first city, that lacks orders. */
function selectFirstAwaiting():void {
  const item=awaitingItems()[0];
  if(!item)return;
  cancelOrderMode();
  selectedUnit=item.unit??null;selectedCity=item.city??null;spectatorContact=null;spectatorCity=null;
  focus(item.position);refresh();
}
function nextAwaiting():void {
  stopReplay();
  group=null;
  if(watching())return;
  const items=awaitingItems();
  if(!items.length){uiMessage(t('notice.allOrdered'));return;}
  cancelOrderMode();
  const current=items.findIndex(i=>i.unit?i.unit===selectedUnit:i.city===selectedCity);
  const item=items[(current+1)%items.length]!;
  selectedUnit=item.unit??null;selectedCity=item.city??null;spectatorContact=null;spectatorCity=null;
  focus(item.position);refresh();openSelectionPanel();
}
function paintPlayerMarkers():void {
  if(watching())return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const visible=(p:Coord)=>{const x=p.x*tileSize-cameraX,y=p.y*tileSize-cameraY;return x>-tileSize&&y>-tileSize&&x<w&&y<h;};
  ctx.save();
  // Idle cities: dashed gold ring.
  ctx.strokeStyle=MARK.order;ctx.lineWidth=Math.max(1.5,tileSize*.06);ctx.setLineDash([Math.max(3,tileSize*.12),Math.max(2,tileSize*.08)]);
  for(const city of view.ownCities){
    if(city.production||!visible(city.position))continue;
    const x=city.position.x*tileSize-cameraX,y=city.position.y*tileSize-cameraY,inset=Math.max(1,tileSize*.04);
    ctx.strokeRect(x+inset,y+inset,tileSize-2*inset,tileSize-2*inset);
  }
  // Recent combat: red burst in the tile corner.
  ctx.setLineDash([]);ctx.strokeStyle=MARK.combat;ctx.lineWidth=Math.max(1.5,tileSize*.07);
  for(const site of combatSites(view,reportsGame(),combatMarkersSince)){
    if(!visible(site))continue;
    const cx=site.x*tileSize-cameraX+tileSize*.8,cy=site.y*tileSize-cameraY+tileSize*.2,r=Math.max(3,tileSize*.16);
    ctx.beginPath();
    for(let i=0;i<4;i++){const a=i*Math.PI/4;ctx.moveTo(cx-Math.cos(a)*r,cy-Math.sin(a)*r);ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);}
    ctx.stroke();
  }
  ctx.restore();
}
function endGroup():void {
  if(!group)return;
  group=null;cancelOrderMode();refresh();
}
const groupUnits=()=>group?unitsInBox(view.ownUnits,group):[];
function startGroup(unit:Unit):void {
  if(endTurnGrace!==null){uiMessage(t('notice.turnEnded'));return;}
  cancelOrderMode();clearOrderPath();
  group={from:{...unit.position},to:{...unit.position}};
  selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;
  refresh();uncoverMap();uiMessage(t('group.start'));
}
function giveGroupOrder(order:Unit['order']):void {
  const ids=groupUnits().map(u=>u.id),kind=order.kind;
  const label=t(kind==='none'?'order.clear':kind==='move-to'?'order.moveTo':kind==='sentry'?'order.sentry':kind==='skip'?'order.skip':kind==='go-home'?'order.goHome':kind==='random'?'order.random':kind==='load-ship'?'order.load':'order.unload');
  let given=0;
  const done=dispatch(()=>{
    const result=orderGroup(game,ids,order);
    given=result.given;
    return ['move-to','go-home','random'].includes(kind)?runMoveToOrders(result.game):result.game;
  },false,t('undo.action.orderFor',{order:label,unit:t('group.name',{count:ids.length})}),{op:'orderGroup',unitIds:ids,order});
  if(!done&&!seatedNow())return;
  endGroup();
  if(done)uiMessage(t('group.given',{order:label,given,count:ids.length}));
}
function clearCityOrders(city:City):void {
  const ids=unitsInCity(view.ownUnits,city).filter(u=>u.order.kind!=='none').map(u=>u.id);
  if(!ids.length)return;
  const order={kind:'none'} as const;
  if(dispatch(()=>orderGroup(game,ids,order).game,false,t('undo.action.orderFor',{order:t('order.clear'),unit:t('group.name',{count:ids.length})}),{op:'orderGroup',unitIds:ids,order}))
    uiMessage(t('notice.cityCleared',{count:ids.length,city:cityName(city.id)}));
}
function paintGroup():void {
  if(!group)return;
  const {x0,y0,x1,y1}=boxBounds(group),x=x0*tileSize-cameraX,y=y0*tileSize-cameraY,w=(x1-x0+1)*tileSize,h=(y1-y0+1)*tileSize;
  ctx.save();
  ctx.globalAlpha=.14;ctx.fillStyle=MARK.candidate;ctx.fillRect(x,y,w,h);ctx.globalAlpha=1;
  ctx.lineWidth=4;ctx.strokeStyle=MARK.outline;ctx.strokeRect(x,y,w,h);
  ctx.lineWidth=2;ctx.strokeStyle=MARK.selected;ctx.setLineDash([8,5]);ctx.strokeRect(x,y,w,h);
  ctx.restore();
}
/** The attack replay that is running: which attack, its pictures and the one shown. */
let replay:{attacks:readonly GameEvent[];index:number;frames:ReplayFrame[];frame:number;timer:number}|null=null;
const REPLAY_START_MS=900,REPLAY_HIT_MS=450,REPLAY_END_MS=1800;
function syncReplayButton():void {
  const button=el('replayAttacks') as HTMLButtonElement,count=view.attacks?.length??0;
  button.disabled=!replay&&!count;
  setHtmlIfChanged(button,replay?`${lineIcon('pause')}<span>${t('replay.stop')}</span>`:`${lineIcon('play')}<span>${count?t('replay.button',{count}):t('replay.none')}</span>`);
}
function stopReplay():void {
  if(!replay)return;
  window.clearTimeout(replay.timer);
  replay=null;syncReplayButton();schedulePaint();
}
/** Show attack `index`, then the ones after it. With Reduce Motion each goes straight to its outcome. */
function showAttack(attacks:readonly GameEvent[],index:number):void {
  const event=attacks[index],fight=event?.fight;
  if(!event||!fight){stopReplay();return;}
  const all=replayFrames(fight),frames=matchMedia('(prefers-reduced-motion: reduce)').matches?all.slice(-1):all;
  const running={attacks,index,frames,frame:0,timer:0};
  replay=running;
  syncReplayButton();focus(fight.at);
  const values={n:index+1,total:attacks.length};
  const show=():void=>{
    const picture=frames[running.frame]!;
    uiMessage(picture.done?t('replay.end',{...values,report:readableEvent(event,[...view.ownUnits,...view.enemies],reportsGame().cities,uiLocale())}):t('replay.start',{...values,...fight.at}));
    schedulePaint();
    running.timer=window.setTimeout(()=>{
      if(replay!==running)return;
      running.frame++;
      if(running.frame<frames.length)show();else showAttack(attacks,index+1);
    },picture.done?REPLAY_END_MS:running.frame===0?REPLAY_START_MS:REPLAY_HIT_MS);
  };
  show();
}
/** The replayed attack over the map: both sides on their squares with the strength they have left. */
function paintReplay():void {
  if(!replay)return;
  const fight=replay.attacks[replay.index]!.fight!,picture=replay.frames[replay.frame]!,s=tileSize;
  const corner=(p:Coord)=>({x:p.x*s-cameraX,y:p.y*s-cameraY});
  const from=corner(fight.from),at=corner(fight.at);
  const fighter=(where:{x:number;y:number},side:{owner:string;kind:UnitType},left:number,struck:boolean,lost:boolean):void=>{
    ctx.fillStyle=MARK.outline;ctx.fillRect(where.x,where.y,s,s);
    ctx.globalAlpha=lost?.35:1;
    drawUnit(ctx,side.kind,where.x,where.y,s,ownerColor(side.owner),drawnForm(s,s));
    ctx.globalAlpha=1;
    ctx.font=`bold ${Math.max(12,s*.34)}px ui-monospace, monospace`;ctx.textAlign='right';ctx.textBaseline='top';
    ctx.strokeStyle=MARK.outline;ctx.lineWidth=3;ctx.fillStyle=MARK.stackCount;
    ctx.strokeText(String(left),where.x+s-2,where.y+1);ctx.fillText(String(left),where.x+s-2,where.y+1);
    if(struck||lost){
      ctx.strokeStyle=MARK.combat;ctx.lineWidth=Math.max(2,s*.08);ctx.beginPath();
      ctx.moveTo(where.x+s*.2,where.y+s*.2);ctx.lineTo(where.x+s*.8,where.y+s*.8);
      ctx.moveTo(where.x+s*.8,where.y+s*.2);ctx.lineTo(where.x+s*.2,where.y+s*.8);ctx.stroke();
    }
  };
  ctx.save();
  fighter(from,fight.attacker,picture.attacker,picture.struck==='attacker',picture.done&&!fight.attackerWon);
  if(fight.defender)fighter(at,fight.defender,picture.defender??0,picture.struck==='defender',picture.done&&fight.attackerWon);
  ctx.strokeStyle=MARK.combat;ctx.lineWidth=Math.max(2,s*.07);
  ctx.strokeRect(from.x+1,from.y+1,s-2,s-2);ctx.strokeRect(at.x+1,at.y+1,s-2,s-2);
  ctx.beginPath();ctx.moveTo(from.x+s/2,from.y+s/2);ctx.lineTo(at.x+s/2,at.y+s/2);ctx.setLineDash([s*.12,s*.1]);ctx.stroke();
  ctx.restore();
}
function setProductionMap(on:boolean):void {
  productionMap=on;
  (el('productionMap') as HTMLInputElement).checked=on;
}
/** Overview parts that a match with a person has in both its forms: on this device and live. */
function refreshOverview():void {
  if(productionMap&&selectedUnit)setProductionMap(false);
  if(selectedUnit||selectedCity)group=null;
  setHtmlIfChanged(el('shipList'),shipListHtml(view));
  syncReplayButton();
}
function buildRenderParams():RenderParams{
  const displayUnits=productionMap?[]:[...view.enemies.map(e=>({id:e.id,kind:e.kind,position:e.position,owner:e.owner,stale:e.stale})),
    ...view.ownUnits.filter(u=>!u.aboard).map(u=>({id:u.id,kind:u.kind,position:u.position,owner:u.owner,stale:false}))];
  // In a match `game` is the local game kept for later: its map may be another size, and its seed is not this one's.
  const map=seated()?null:game.campaignMap;
  const frame={title:t('frame.title'),map:map?t('stats.seed',{layout:map.layout,seed:String(map.seed)}):''};
  return {frame,view,game:reportsGame(),viewer:viewerFaction(),tileSize,cameraX,cameraY,revealSpectatorTerrain,selectedUnit,selectedCity,spectatorContact,spectatorCity,pickable:pickableUnits(),productionMap,
    postPaint:()=>{paintOrderOverlays(displayUnits);paintPlayerMarkers();paintGroup();paintOrderPreview();paintReplay();paintMapCursor();}};
}
/** Corner brackets around the cursor square: a dark stroke under a white one, so they show on any terrain. */
function paintMapCursor():void {
  if(!mapCursor)return;
  const x=mapCursor.x*tileSize-cameraX,y=mapCursor.y*tileSize-cameraY,leg=tileSize*.3,s=tileSize;
  ctx.save();
  ctx.beginPath();
  for(const [cx,cy,dx,dy] of [[x,y,1,1],[x+s,y,-1,1],[x,y+s,1,-1],[x+s,y+s,-1,-1]] as const){
    ctx.moveTo(cx+dx*leg,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+dy*leg);
  }
  ctx.lineCap='square';
  ctx.strokeStyle=MARK.outline;ctx.lineWidth=4;ctx.stroke();
  ctx.strokeStyle=MARK.cursor;ctx.lineWidth=2;ctx.stroke();
  ctx.restore();
}
function moveMapCursor(delta:Coord):void {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const start=mapCursor??cursorStart({
    target:orderMode?.target??null,
    unit:view.ownUnits.find(u=>u.id===selectedUnit)?.position??null,
    city:view.ownCities.find(c=>c.id===selectedCity)?.position??null,
    center:{x:Math.floor((cameraX+w/2)/tileSize),y:Math.floor((cameraY+h/2)/tileSize)},
  });
  mapCursor=moveCursor(start,delta,view.width,view.height);
  const sx=mapCursor.x*tileSize-cameraX,sy=mapCursor.y*tileSize-cameraY;
  if(sx<0||sy<0||sx+tileSize>w||sy+tileSize>h)focus(mapCursor);else schedulePaint();
  el('mapCursorText').textContent=describeCell(view,mapCursor,unit=>localUnitName(unit,uiLocale()));
}
function clearMapCursor():void {
  if(!mapCursor)return;
  mapCursor=null;
  el('mapCursorText').textContent='';
  schedulePaint();
}
function invalidateMapLayer():void{renderer.invalidateMapLayer();}
function paint():void{renderer.paint(buildRenderParams());}
function schedulePaint():void{renderer.schedulePaint(buildRenderParams());}
function beginZoomGesture():void{renderer.beginZoomGesture(tileSize);}
function publishMapPaintProbe():void {
  // observer-batching.mjs evaluates a slice of this file in vm without `window`.
  if(typeof window==='undefined')return;
  (window as Window&{empirataMapPaintProbe?:unknown}).empirataMapPaintProbe={
    stats:()=>renderer.mapPaintStats,
    reset(){renderer.resetPaintStats();},
    paintOnce:()=>paint(),
    refreshOnce(){refresh();paint();},
    orderGoals:()=>showSpectatorOrderGoals,
    selectionPathLength(){const path=pathForSelection();return path?path.length:0;},
    /** Unit routes drawn by the last paint. */
    pathsDrawn(){paint();return pathsDrawn;},
    /** The selected unit's trail lines drawn by a fresh paint, one for each recent round it moved in. */
    trailsDrawn(){paint();return trailsDrawn;},
    /** How many finished rounds of trails are kept. */
    trailRounds(){return lastRoundTrailsGame===game?recentTrails.length:0;},
    countPathStrokes(){
      let strokes=0;
      const stroke=ctx.stroke.bind(ctx);
      ctx.stroke=()=>{strokes++;stroke();};
      try{paint();}finally{ctx.stroke=stroke;}
      return strokes;
    },
    invalidateAndPaint(){invalidateMapLayer();paint();},
    setReveal(enabled:boolean){
      revealSpectatorTerrain=enabled;
      (el('spectatorTerrain') as HTMLInputElement).checked=enabled;
      invalidateMapLayer();paint();
    },
    /** Playwright smoke: the world tile at the centre of the map, and the zoom. */
    camera(){return {centerX:(cameraX+canvas.clientWidth/2)/tileSize,centerY:(cameraY+canvas.clientHeight/2)/tileSize,tileSize,width:canvas.clientWidth,worldWidth:view.width,worldHeight:view.height};},
    /** Playwright smoke: put a world tile at the centre of the map. */
    centerOn(pos:Coord){focus(pos);},
    /** Playwright smoke: tap a map cell through the same path as the UI. A tap on the zoomed-out
     * overview only zooms in, so zoom first, then tap the cell exactly once (a tap can also
     * target an order or attack, which must not repeat). */
    selectMapCell(pos:Coord){
      for(let attempt=0;attempt<4&&zoomToCellForTap(pos);attempt++){/* zoom until a tap reaches the cell */}
      tapTile(pos,true);
    },
  };
}
publishMapPaintProbe();
/** Play/Pause in the status line (rev 7 Observer). Only plain properties, so the sliced playback smokes run it. */
function setPlayButton(playing:boolean):void {
  const button=el('autoPlay');
  el('autoPlayLabel').textContent=t(playing?'playback.pause':'playback.play');
  button.ariaPressed=String(playing);
  button.ariaLabel=t(playing?'playback.pause':'playback.play');
}
function pausePlayback():void {
  playbackGeneration++;
  if(playback!==null){clearTimeout(playback);playback=null;}
  dropOpenLabRound();
  setPlayButton(false);
  (el('advanceRounds') as HTMLButtonElement).disabled=gameOutcome(game).state==='finished';
  (el('nextRound') as HTMLButtonElement).disabled=gameOutcome(game).state==='finished';
  setMapActivity(null);
  setObserverProgress(null);
  flushObserverBatch();
}
/** Yield within and between rounds so painting, Pause and scenario changes
 * can interrupt even a 100-round advance. Never run overlapping timers.
 */
function startRoundPlayback(repeat:boolean):void {
  pausePlayback();if(game.scenario!=='ai-vs-ai'||gameOutcome(game).state==='finished')return;
  const generation=playbackGeneration;
  let target=roundsPerAdvance,completed=0;
  setPlayButton(true);
  // The last message has been read by now; clear it so nothing covers the map while rounds run.
  uiMessage('');
  (el('advanceRounds') as HTMLButtonElement).disabled=true;
  (el('nextRound') as HTMLButtonElement).disabled=true;
  const progress=()=>{
    setObserverProgress(t('playback.advancing'),t('playback.progress',{done:completed+1,target}));
  };
  progress();
  const tick=()=>{
    if(generation!==playbackGeneration)return;
    if(completed===0&&openRound===null){target=roundsPerAdvance;progress();}
    if(game.scenario!=='ai-vs-ai'||gameOutcome(game).state==='finished'){pausePlayback();return;}
    if(openRound===null){
      normalizeSpectatorPlaybackTurn();
      openRound=labRoundSteps(game);
    }
    // Run the round in slices: between slices the page draws and Pause is heard.
    const deadline=performance.now()+ROUND_SLICE_MS;
    let step:IteratorResult<number,Game>;
    const previousTracer=setMoveTracer(recordTrailStep);
    try{do step=openRound.next();while(!step.done&&performance.now()<deadline);}
    catch(error){
      setMoveTracer(previousTracer);
      roundTrailsBuilding=new Map();
      uiMessage(error instanceof Error?error.message:t('notice.advanceFailed'));
      pausePlayback();
      return;
    }
    setMoveTracer(previousTracer);
    if(!step.done){
      setObserverProgress(spectatorPhaseMessage(step.value),t('playback.progressRound',{done:completed+1,target,round:game.round}));
      playback=setTimeout(tick,0);
      return;
    }
    openRound=null;
    const after=step.value;
    const trails=roundTrailsBuilding,before=game;roundTrailsBuilding=new Map();
    if(!dispatch(()=>after,true)){
      uiMessage(t('notice.playbackFailed'));
      pausePlayback();
      return;
    }
    if(lastRoundTrailsGame!==before)recentTrails=[];
    recentTrails=[...recentTrails,trails].slice(-TRAIL_ROUNDS);lastRoundTrailsGame=game;
    completed++;progress();
    if(gameOutcome(game).state==='finished'){pausePlayback();return;}
    if(completed===target){
      observerRefreshPending=true;
      flushObserverBatch();
      if(!repeat){pausePlayback();uiMessage(`Advanced ${completed} ${completed===1?'round':'rounds'} to round ${shownRound(game)}.`);return;}
      completed=0;
      progress();
      playback=setTimeout(tick,750);
    }else playback=setTimeout(tick,0);
  };
  playback=setTimeout(tick,repeat?750:0);
}
function dispatch(operation:()=>Game,deferObserverRefresh=false,undoLabel:string|null=t('undo.action.last'),command?:MatchCommand):boolean {
  stopReplay();
  if(endTurnGrace!==null){uiMessage(t('notice.turnEnded'));return false;}
  if(computerTurn!==null){uiMessage(t('notice.computerMoving'));return false;}
  if(finishedGame()){uiMessage(t('notice.gameOver'));return false;}
  if(liveMatch&&seated()){
    if(!command||!liveMatch.status())return false;
    void liveMatch.command(command);
    return false;
  }
  if(gameOutcome(game).state==='finished'){uiMessage(t('notice.gameOver'));return false;}
  try {
    const before=game.nextEventId,previous=game;
    const recordUndo=undoLabel!==null&&!deferObserverRefresh&&game.scenario!=='ai-vs-ai';
    const snapshot=recordUndo?structuredClone(game):null;
    const draws=recordUndo?game.rng.draws:0;
    game=operation();
    if(finishedGame())recordWar(warFor(game,playerFaction()));
    // An observer of a computer vs computer game hears both sides; a player hears their own side's reports.
    playCues(soundCues(previous,game,game.scenario==='ai-vs-ai'?null:playerFaction()));
    if(snapshot){
      replacedGame=null;
      // Combat (an RNG draw) and scouting are final: what they showed cannot be taken back (plan 4.1).
      const cleared=undoClearedBy(snapshot,game,draws);
      if(cleared){undoStack=[];undoCleared=cleared;}
      else{undoStack.push({game:snapshot,label:undoLabel!,selectedUnit,selectedCity});if(undoStack.length>30)undoStack.shift();undoCleared=null;}
      syncUndoButton();
    }
    if(deferObserverRefresh){observerRefreshPending=true;return true;}
    refresh();
    const result=view.events.filter(e=>e.id>=before&&e.kind==='combat').at(-1);
    if(result){
      if(combatMarkersSince>before)combatMarkersSince=before;
      uiMessage(t('notice.combat',{report:readableEvent(result,[...view.ownUnits,...view.enemies],game.cities,uiLocale())}));
    }
    void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
    return true;
  } catch(error) {uiMessage(error instanceof Error?error.message:String(error));return false;}
}
function syncUndoButton():void {
  const button=el('undoButton') as HTMLButtonElement;
  const graceActive=endTurnGrace!==null;
  const next=undoStack.at(-1)??replacedGame;
  button.disabled=!graceActive&&(!next||gameOutcome(game).state==='finished'&&!replacedGame);
  const label=undoButtonLabel({graceActive,nextLabel:next?.label??null,stackDepth:undoStack.length,cleared:undoCleared});
  button.title=label;button.setAttribute('aria-label',label);
}
function undo():void {
  if(endTurnGrace!==null){undoEndTurn();return;}
  if(seated())return;
  const entry=undoStack.pop()??replacedGame;
  if(!entry){uiMessage(t('notice.nothingToUndo'));return;}
  undoCleared=null;
  const restoringGame=entry===replacedGame;
  replacedGame=null;
  pausePlayback();
  orderMode=null;
  game=entry.game;selectedUnit=entry.selectedUnit;selectedCity=entry.selectedCity;spectatorContact=null;spectatorCity=null;
  if(restoringGame){resultModal.reset();observer='blue';spectatorMode='both';invalidateMapLayer();setCurrentSlot(replacedSlot);}
  refresh();syncUndoButton();
  void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
  uiMessage(restoringGame?t('notice.previousRestored'):t('notice.undid',{action:entry.label}));
}
/**
 * Undo end turn against the computer (rev 7 EndTurnUndo, plan 4.2). End turn starts a short grace period:
 * the computer has not moved, nothing in the game has changed, and Undo end turn (or Undo, or Ctrl/⌘+Z)
 * simply returns the turn. When the period ends the computer moves and the turn is final.
 */
let endTurnGrace:number|null=null;
/** What happens when the grace period runs out: the computer moves, or a live match is sent End turn. */
let endTurnGraceResolve:(()=>void)|null=null;
/** The side that moves next, for the status line and the header during the grace period. */
let endTurnGraceOpponent:'blue'|'red'='red';
function syncEndTurnGrace():void {
  const pending=endTurnGrace!==null;
  document.body.classList.toggle('turn-ended',pending);
  el('undoEndTurn').hidden=!pending;
  if(pending)showTurnSlot(playerTurnHtml(endTurnGraceOpponent),t('turn.title',{faction:endTurnGraceOpponent}));
  else if(!seated()&&game.scenario!=='ai-vs-ai')clearTurnSlot();
  if(!seated()&&game.scenario!=='ai-vs-ai')setStripTurn(shownRound(game),graceStrip()??stripPlayer(game.active==='red'?'red':'blue'));
  else if(pending&&seated())setStripTurn(view.round,graceStrip()!);
  applyEndTurn();syncUndoButton();
  // A live seat redraws its own header and buttons from the latest status.
  if(!pending&&seated()){const seat=seatedNow();if(seat)refreshSeat(seat);}
}
/**
 * Start the grace period (rev 7 plan 4.2 and 4.3; Edward 2026-12-12: 3 s, then final). Nothing is changed or
 * sent until it runs out, so undoing it needs no snapshot and no message to the server.
 */
function beginEndTurnGrace(resolve:()=>void,opponent:'blue'|'red'):void {
  if(endTurnGrace!==null)return;
  cancelOrderMode();
  endTurnGraceResolve=resolve;endTurnGraceOpponent=opponent;
  endTurnGrace=window.setTimeout(resolveEndTurn,endTurnGraceMs((window as unknown as {empirataEndTurnGraceMs?:unknown}).empirataEndTurnGraceMs));
  setMapActivity(t('activity.turnEnded'),t('activity.notMoved',{faction:opponent}));
  syncEndTurnGrace();
}
/** Drop the grace period without moving the computer. Returns whether one was running. */
function cancelEndTurnGrace():boolean {
  if(endTurnGrace===null)return false;
  window.clearTimeout(endTurnGrace);endTurnGrace=null;endTurnGraceResolve=null;
  setMapActivity(null);
  syncEndTurnGrace();
  return true;
}
function undoEndTurn():void {
  if(cancelEndTurnGrace())uiMessage(t('notice.endTurnUndone'));
}
function resolveEndTurn():void {
  const resolve=endTurnGraceResolve;
  if(endTurnGrace===null||!resolve)return;
  endTurnGrace=null;endTurnGraceResolve=null;
  setMapActivity(null);
  syncEndTurnGrace();
  resolve();
}
/** In a live match: End turn goes to the server only now, after the grace period. */
function sendLiveEndTurn():void {
  if(liveMatch&&seated()&&liveMatch.status()){void liveMatch.command({op:'endTurn'});return;}
  uiMessage(t('notice.endTurnNotSent'));
}
/**
 * Against the computer: Red moves now. The round is worked out in slices on a private copy, so the page keeps
 * drawing. Until it is done nothing may change the game (`dispatch` refuses); if the game is replaced meanwhile
 * (New game, Load, Undo), the round is dropped.
 */
function computerTakesTurn():void {
  if(computerTurn!==null)return;
  setMapActivity(t('activity.computerTurn'),t('activity.resolving'));
  const base=game,steps=labRoundSteps(game);
  computerTurn=steps;
  const stop=():void=>{computerTurn=null;setMapActivity(null);};
  const slice=():void=>{
    if(computerTurn!==steps)return;
    if(game!==base){stop();return;}
    const deadline=performance.now()+ROUND_SLICE_MS;
    let step:IteratorResult<number,Game>;
    try{do step=steps.next();while(!step.done&&performance.now()<deadline);}
    catch(error){stop();uiMessage(error instanceof Error?error.message:String(error));return;}
    if(!step.done){window.setTimeout(slice,0);return;}
    stop();
    const since=game.nextEventId,after=step.value;
    if(!dispatch(()=>after,false,null))return;
    undoStack=[];undoCleared=null;combatMarkersSince=since;syncUndoButton();paint();selectFirstAwaiting();
    uiMessage(t('notice.redDone',{round:game.round}));
  };
  requestAnimationFrame(()=>window.setTimeout(slice,0));
}
/** Keep the outgoing game so a New game / scenario start can be undone (replaces confirm dialogs). */
function rememberReplacedGame():void {
  // Leaving a game that is well under way counts, as in the original; finishing it later replaces the result.
  // A finished one was counted as it ended; one only loaded to look at was not played here.
  if(!finishedGame())recordWar(warFor(game,playerFaction()));
  replacedSlot=keepCurrentGame();
  cancelEndTurnGrace();
  setCurrentSlot(null);
  replacedGame={game,label:t('undo.action.newGame'),selectedUnit,selectedCity};
  undoStack=[];undoCleared=null;
  combatMarkersSince=Number.MAX_SAFE_INTEGER;
}
function setCurrentSlot(id:string|null):void{
  currentSlot=id;
  try{if(id)localStorage.setItem(CURRENT_SLOT_KEY,id);else localStorage.removeItem(CURRENT_SLOT_KEY);}catch{/* storage unavailable */}
}
function persistSavedGames(put:{id:string;json:string}|null,removed:string[]):void{
  const index=savedIndex.slice();
  savedWrite=savedWrite.then(()=>writeSavedGames(index,put,removed)).catch(()=>uiMessage(t('notice.savedUnavailable')));
}
/**
 * Copies the outgoing local game into Saved games (updating its own slot if it came from one).
 * Returns the slot id, or null when the game is not kept (round 1 with no slot).
 * `force` keeps a round-1 game too (the player asked by naming it).
 */
function keepCurrentGame(force=false):string|null{
  if(!force&&!shouldKeep(game,currentSlot))return null;
  const id=currentSlot??newSlotId(Date.now());
  const name=savedIndex.find(m=>m.id===id)?.name;
  return storeSlot(id,name);
}
/** Writes the current game under `id` with `name`, first in the list; reports a drop past the cap. */
function storeSlot(id:string,name:string|undefined):string{
  const entry={id,title:savedGameTitle(game),round:game.round,savedAt:Date.now(),...(name?{name}:{})};
  const {index,dropped}=upsertSavedGame(savedIndex,entry);
  savedIndex=index;
  persistSavedGames({id,json:exportAutosave(game)},dropped);
  if(dropped.length)uiMessage(t('notice.savedCap',{cap:SAVED_GAMES_CAP}));
  return id;
}
/** The current game's name in the list: the player's name for its slot, else the automatic title. */
function currentGameTitle():string{
  const meta=currentSlot?savedIndex.find(m=>m.id===currentSlot):undefined;
  return meta?.name??savedGameTitle(game);
}
function renderSavedGames():void{
  const current=seated()?null:{title:currentGameTitle(),round:game.round};
  if(renamingSlot===CURRENT_ROW&&!current)renamingSlot=null;
  if(savedMenu===CURRENT_ROW&&!current)savedMenu=null;
  el('savedGamesList').innerHTML=savedGamesHtml(savedIndex,currentSlot,current,{confirmDelete:confirmDeleteSlot,renaming:renamingSlot,menu:savedMenu});
  el('savedGamesCount').textContent=String(savedGamesCount(savedIndex,currentSlot,current));
}
function savedMenuButton(key:string):HTMLButtonElement|null{
  return el('savedGamesList').querySelector<HTMLButtonElement>(`[data-saved="menu:${CSS.escape(key)}"]`);
}
function savedMenuItems():HTMLButtonElement[]{
  return Array.from(el('savedGamesList').querySelectorAll<HTMLButtonElement>('.saved-game-menu [role="menuitem"]'));
}
function cancelDeleteConfirm():void{
  if(confirmDeleteTimer){clearTimeout(confirmDeleteTimer);confirmDeleteTimer=null;}
  confirmDeleteSlot=null;
}
/** Opens one row's ⋯ menu and puts focus on its first item. */
function openSavedMenu(key:string):void{
  cancelDeleteConfirm();
  savedMenu=key;renderSavedGames();
  document.getElementById(savedMenuId(key))?.scrollIntoView({block:'nearest'});
  savedMenuItems()[0]?.focus();
}
/**
 * Closes the open ⋯ menu in place, without redrawing the list, so focus that is moving to another control
 * keeps it. `refocus` puts focus back on the ⋯ button.
 */
function closeSavedMenu(refocus:boolean):void{
  if(savedMenu===null)return;
  const key=savedMenu;savedMenu=null;
  if(confirmDeleteSlot!==null)cancelDeleteConfirm();
  const button=savedMenuButton(key);
  if(refocus)button?.focus();
  document.getElementById(savedMenuId(key))?.remove();
  button?.setAttribute('aria-expanded','false');button?.removeAttribute('aria-controls');
}
/** Opens the name field on one row and puts the cursor in it. */
function startRename(key:string):void{
  confirmDeleteSlot=null;savedMenu=null;
  renamingSlot=key;renderSavedGames();
  const input=el('savedGamesList').querySelector<HTMLInputElement>(`form[data-rename="${CSS.escape(key)}"] input`);
  input?.focus();input?.select();
}
/** Closes the name field and returns focus to that row's Rename button. */
function endRename(key:string):void{
  renamingSlot=null;renderSavedGames();
  savedMenuButton(key)?.focus();
}
/** Saves a typed name. Naming the current game keeps it in Saved games, even at round 1. */
function finishRename(key:string,typed:string):void{
  const name=cleanSavedName(typed);
  let id=key;
  if(key===CURRENT_ROW){
    if(seated()){endRename(key);return;}
    id=currentSlot??keepCurrentGame(true)!;
    setCurrentSlot(id);
  }
  if(!savedIndex.some(m=>m.id===id)){endRename(key);return;}
  savedIndex=renameSavedGame(savedIndex,id,typed);
  persistSavedGames(null,[]);
  endRename(key);
  const meta=savedIndex.find(m=>m.id===id)!;
  uiMessage(name?t('notice.renamed',{title:displayTitle(meta)}):t('notice.nameCleared',{title:meta.title}));
  syncCurrentGameNote();
}
/** Keeps a snapshot of the current game as a new entry; play continues in the current game. */
function keepCopy():void{
  if(seated())return;
  const name=currentSlot?savedIndex.find(m=>m.id===currentSlot)?.name:undefined;
  storeSlot(newSlotId(Date.now()),name);
  savedMenu=null;renderSavedGames();
  savedMenuButton(CURRENT_ROW)?.focus();
  uiMessage(t('notice.keptCopy',{title:currentGameTitle(),round:game.round}));
}
async function loadSlot(id:string):Promise<void>{
  if(seated()){closeGameMenu();askToLeave(()=>void loadSlot(id));return;}
  let loaded:Game;
  try{loaded=await loadSavedGame(id);if(loaded.active!=='blue')throw new Error(t('error.savedNotBlue'));}
  catch(error){uiMessage(error instanceof Error?error.message:t('error.savedLoad'));return;}
  closeGameMenu();
  rememberReplacedGame();
  setCurrentSlot(id);
  pausePlayback();resultModal.reset();spectatorContact=null;spectatorCity=null;observer='blue';spectatorMode='both';orderMode=null;clearMapCursor();
  game=loaded;selectedUnit=null;selectedCity=null;
  if(loaded.campaignMap)syncMenuFromCampaign(loaded.campaignMap);
  invalidateMapLayer();refresh();
  const home=game.cities.find(city=>city.owner==='blue');if(home)focus(home.position);
  selectFirstAwaiting();syncUndoButton();
  void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
  uiMessage(t('notice.savedLoaded',{title:currentGameTitle(),round:game.round}));
}
function deleteSlot(id:string):void{
  if(confirmDeleteTimer){clearTimeout(confirmDeleteTimer);confirmDeleteTimer=null;}
  if(confirmDeleteSlot!==id){
    confirmDeleteSlot=id;renderSavedGames();
    (el('savedGamesList').querySelector(`[data-saved="delete:${CSS.escape(id)}"]`) as HTMLButtonElement|null)?.focus();
    confirmDeleteTimer=setTimeout(()=>{
      const focused=document.activeElement instanceof HTMLElement?document.activeElement.dataset.saved:undefined;
      confirmDeleteSlot=null;confirmDeleteTimer=null;renderSavedGames();
      if(focused)el('savedGamesList').querySelector<HTMLButtonElement>(`[data-saved="${CSS.escape(focused)}"]`)?.focus();
    },4000);
    return;
  }
  confirmDeleteSlot=null;savedMenu=null;
  const meta=savedIndex.find(m=>m.id===id);
  savedIndex=removeSavedGame(savedIndex,id);
  persistSavedGames(null,[id]);
  renderSavedGames();
  el('gameTabSaved').focus();
  if(meta)uiMessage(t('notice.deleted',{title:displayTitle(meta),round:meta.round}));
}
/** The match whose Remove waits for a second press, and the timer that takes the question back. */
let confirmRemoveMatch:string|null=null,confirmRemoveTimer:ReturnType<typeof setTimeout>|null=null;
function cancelRemoveConfirm():void{
  if(confirmRemoveTimer){clearTimeout(confirmRemoveTimer);confirmRemoveTimer=null;}
  confirmRemoveMatch=null;
}
/** Saved › Matches you left. Only a match server can open them again, so without one they stay hidden. */
function renderMatchesLeft():void{
  const matches=liveMatch?.matchesLeft()??[];
  el('matchesLeft').hidden=matches.length===0;
  el('matchesLeftCount').textContent=String(matches.length);
  el('matchesLeftList').innerHTML=matchesLeftHtml(matches,{confirmRemove:confirmRemoveMatch});
}
/** Draws the list again and keeps focus on the button that had it. */
function redrawMatchesLeft():void{
  const focused=document.activeElement instanceof HTMLElement?document.activeElement.dataset.match:undefined;
  renderMatchesLeft();
  if(focused)el('matchesLeftList').querySelector<HTMLButtonElement>(`[data-match="${CSS.escape(focused)}"]`)?.focus();
}
async function openMatchLeft(id:string):Promise<void>{
  // Another tab may have removed it since this menu opened: show the list as it is now, and leave nothing.
  if(!liveMatch?.matchesLeft().some(match=>match.id===id)){renderMatchesLeft();el('gameTabSaved').focus();return;}
  closeGameMenu();
  if(seated()){askToLeave(()=>void openMatchLeft(id));return;}
  await liveMatch.openLeft(id);
  if(liveMatch.status())uiMessage(t('notice.matchRestored'));
}
function removeMatchLeft(id:string):void{
  const again=confirmRemoveMatch===id;
  cancelRemoveConfirm();
  if(!again){
    confirmRemoveMatch=id;redrawMatchesLeft();
    confirmRemoveTimer=setTimeout(()=>{cancelRemoveConfirm();redrawMatchesLeft();},4000);
    return;
  }
  const match=liveMatch?.matchesLeft().find(known=>known.id===id);
  liveMatch?.removeLeft(id);
  renderMatchesLeft();
  el('gameTabSaved').focus();
  if(match)uiMessage(t('notice.matchRemoved',{match:matchLeftTitle(match),round:match.round}));
}
function resize():void{
  const rect=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  canvas.width=Math.max(1,Math.floor(rect.width*ratio));canvas.height=Math.max(1,Math.floor(rect.height*ratio));
  ctx.setTransform(ratio,0,0,ratio,0,0);
  // Keep the world point at the centre of the map, and the zoom, when the map changes size
  // (dock shown or hidden, rotation, window resize).
  if(lastMapWidth>0){cameraX+=(lastMapWidth-rect.width)/2;cameraY+=(lastMapHeight-rect.height)/2;}
  lastMapWidth=rect.width;lastMapHeight=rect.height;
  clamp();paint();
}
let lastMapWidth=0,lastMapHeight=0;
function clamp():void {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  cameraX=clampCameraAxis(cameraX,view.width*tileSize,w);
  cameraY=clampCameraAxis(cameraY,view.height*tileSize,h);
}
function focus(p:Coord):void{
  cameraX=p.x*tileSize-canvas.clientWidth/2;
  cameraY=p.y*tileSize-canvas.clientHeight/2;
  clamp();paint();
}
/** At fit-world scale, zoom toward the tapped cell instead of imprecise selection. */
function zoomToCellForTap(pos:Coord):boolean{
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!isOverviewTileScale(tileSize,w,h,view.width,view.height))return false;
  const old=tileSize;
  tileSize=zoomInForMapTap(tileSize,w,h,view.width,view.height);
  cameraX=(cameraX+w/2)*(tileSize/old)-w/2;
  cameraY=(cameraY+h/2)*(tileSize/old)-h/2;
  cameraX=pos.x*tileSize-w/2;
  cameraY=pos.y*tileSize-h/2;
  clamp();paint();
  uiMessage(t('notice.zoomedIn'));
  return true;
}
/** Zoom steps for one press of a key and of a Zoom button. */
const KEY_ZOOM_STEPS=1.5,BUTTON_ZOOM_STEPS=2;
/** Zoom in (or out, for negative steps) on the mouse pointer while it is over the map, otherwise on the centre of the view. */
function zoom(steps:number):void {
  const old=tileSize,w=canvas.clientWidth,h=canvas.clientHeight,rect=canvas.getBoundingClientRect();
  const anchorX=mapPointer?mapPointer.x-rect.left:w/2,anchorY=mapPointer?mapPointer.y-rect.top:h/2;
  tileSize=clampTileSize(zoomedTileSize(tileSize,steps),w,h,view.width,view.height);
  cameraX=zoomCameraAxis(cameraX,anchorX,old,tileSize);
  cameraY=zoomCameraAxis(cameraY,anchorY,old,tileSize);
  clamp();schedulePaint();
}
/** Squares of open sea kept round a Tiny map's land area when Fit frames it. */
const TINY_FIT_MARGIN=2;
function fitWorld():void {
  // A Tiny map's land lies in a small area in the middle of the grid: Fit frames that area, not the empty sea.
  if(!seated()&&game.campaignMap?.density==='tiny'){
    const land=tinyRegionBounds();
    const frame=fitRegion(canvas.clientWidth,canvas.clientHeight,{left:land.left-TINY_FIT_MARGIN,top:land.top-TINY_FIT_MARGIN,width:land.width+TINY_FIT_MARGIN*2,height:land.height+TINY_FIT_MARGIN*2});
    tileSize=frame.tileSize;cameraX=frame.cameraX;cameraY=frame.cameraY;
    clamp();paint();return;
  }
  tileSize=fitTileSize(canvas.clientWidth,canvas.clientHeight,view.width,view.height);
  cameraX=(view.width*tileSize-canvas.clientWidth)/2;
  cameraY=(view.height*tileSize-canvas.clientHeight)/2;
  clamp();paint();
}
window.addEventListener('empirata-terrain-ready',()=>{invalidateMapLayer();paint();});
function cellFromPointer(ev:PointerEvent):Coord {
  const rect=canvas.getBoundingClientRect();
  return {x:Math.floor((ev.clientX-rect.left+cameraX)/tileSize),y:Math.floor((ev.clientY-rect.top+cameraY)/tileSize)};
}
/** Show a tapped spectator selection from its start: the Selection panel scrolls back to the top.
 * Only user-initiated selection scrolls; background turns never move the panel.
 */
function revealSpectatorInspector():void {
  const body=el('inspector').closest<HTMLElement>('.panel-body');
  if(body)body.scrollTop=0;
}
/** A map tap, stack pick or Next that selects something opens Selection, on every screen size, so its details and
 * orders are in view. Taps that target an order or move a unit never call this. */
function openSelectionPanel():void {
  if(!isPanelOpen('selectionCard'))setPanelOpen('selectionCard',true);
}
function showCityStack(pos:Coord):boolean {
  if(pos.x<0||pos.y<0||pos.x>=view.width||pos.y>=view.height)return false;
  const atTile=(unit:{position:Coord})=>unit.position.x===pos.x&&unit.position.y===pos.y;
  const cityAtTile=()=>view.cells[pos.y*view.width+pos.x]?.city;
  if(!cityAtTile())return false;
  if(playback!==null)pausePlayback();
  const city=cityAtTile();
  if(!city)return false;
  // Cargo is listed under its ship, so units aboard count too.
  const own=view.ownUnits.filter(atTile);
  const enemies=view.enemies.filter(u=>!u.stale&&atTile(u));
  if(!own.length&&!enemies.length)return false;

  // In a match `game` is the local game kept for later, so the coast is read from the map on screen.
  const picker=stackPickerHtml(view,{city:{...city,position:pos},coastal:isCoastal(reportsGame(),pos),own,enemies,observing:watching()});
  el('stackTitle').textContent=picker.title;
  el('stackChoices').innerHTML=picker.body;
  stackDialog.showModal();
  return true;
}
/** Inspect what the stack picker offered; the picker never gives orders. */
function chooseFromStack(choice:StackPick):void {
  clearOrderPath();
  selectedUnit=choice.kind==='unit'?choice.id:null;
  spectatorContact=choice.kind==='contact'?choice.id:null;
  const cityId=choice.kind==='city'?choice.id:null;
  selectedCity=view.ownCities.some(c=>c.id===cityId)?cityId:null;
  spectatorCity=selectedCity?null:cityId;
  refresh();
  openSelectionPanel();
  if(watching())revealSpectatorInspector();
}
el('stackChoices').addEventListener('click',ev=>{
  const button=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-pick]');
  if(!button)return;
  const choice=parsePick(button.dataset.pick);
  if(!choice)return;
  stackDialog.close();
  if(choice!=='cancel')chooseFromStack(choice);
});
function syncOrderModeUi():void {
  const unit=orderMode?view.ownUnits.find(u=>u.id===orderMode!.unitId):undefined;
  targeting=!!(orderMode&&unit);
  if(orderMode&&unit){
    const label=orderLabel(orderMode.kind);
    const target=orderMode.target;
    el('orderBannerTitle').textContent=target?t('orderMode.previewing',{order:label}):label;
    el('orderBannerText').textContent=t(target?'orderMode.prompt.preview':ORDER_PROMPT[orderMode.kind]);
    (el('orderConfirm') as HTMLButtonElement).disabled=!target;
    (el('attackConfirm') as HTMLButtonElement).disabled=!target;
  }
  if(!targeting||!orderMode?.target)hideTargetCard();
  if(!targeting||orderMode?.kind!=='go-direction')hideDirectionRing();
  if(!targeting||orderMode?.kind!=='patrol'||!orderMode.target)hidePatrolPin();
  applyEndTurn();
  syncStatusLine();
  const pressed:Record<string,OrderModeKind>={moveToButton:'move-to',directionButton:'go-direction',patrolButton:'patrol',escortButton:'escort'};
  for(const [id,kind] of Object.entries(pressed)){
    const button=document.getElementById(id);
    if(button)button.setAttribute('aria-pressed',String(orderMode?.kind===kind));
  }
}
/** End turn is off while an order is being targeted (rev 7 Main), on top of whatever the game state says. */
let endTurnBlocked=false;
function applyEndTurn():void {
  (el('nextRound') as HTMLButtonElement).disabled=endTurnBlocked||!!orderMode||endTurnGrace!==null;
}
function setEndTurnBlocked(blocked:boolean):void {
  endTurnBlocked=blocked;applyEndTurn();
}
/** The preview card beside the target marker. It is an overlay: showing it moves nothing else. */
let targetCardKey='';
function hideTargetCard():void {
  const card=el('targetCard');
  if(!card.hidden)card.hidden=true;
  targetCardKey='';
}
/** Attack preview: odds from the same rules as resolveCombat / resolveCityAssault (plan 3.3, OrderAttack). */
function attackCardContent(unit:Unit,target:Coord):ReturnType<typeof attackCardHtml>|null {
  const at=attackTargets(view,unit).find(t=>t.at.x===target.x&&t.at.y===target.y);
  if(!at)return null;
  const efficiency=(owner:string)=>{
    if(seatedNow())return 50;
    try{return combatEfficiency(game,owner);}catch{return 50;}
  };
  const cell=view.cells[target.y*view.width+target.x];
  if(unit.kind==='army'&&cell?.city&&cell.city.owner!==unit.owner){
    // City assault uses the base efficiency, without the classic AI grade factor.
    const base=seatedNow()?50:game.players.find(p=>p.id===unit.owner)?.combatEfficiency??50;
    return attackCardHtml({target,targetHtml:at.html,band:cityOdds(base).band,city:true});
  }
  const enemy=view.enemies.find(e=>!e.stale&&e.position.x===target.x&&e.position.y===target.y);
  if(!enemy)return null;
  // Only damage this player saw in its own fights (engine `seenDamage`); the enemy may have more.
  const seen=enemy.damageAtLeast??0;
  const odds=unitOdds({kind:unit.kind,damage:unit.damage,efficiency:efficiency(unit.owner)},{kind:enemy.kind,damage:seen,efficiency:efficiency(enemy.owner)});
  return attackCardHtml({target,targetHtml:at.html,band:odds.band,seenHits:seen,
    yours:{label:t('attack.yours'),kind:unit.kind,owner:unit.owner,...odds.yours,known:true},
    theirs:{label:ownedUnitHtml(enemy.owner,enemy.kind).replace(/<[^>]*>/g,''),kind:enemy.kind,owner:enemy.owner,...odds.theirs,known:false}});
}
function showTargetCard(unit:Unit,target:Coord,steps:number|null):void {
  const mode=orderMode!;
  const card=el('targetCard'),holder=card.parentElement!;
  const attack=mode.kind==='attack';
  card.classList.toggle('is-attack',attack);
  (el('orderConfirm') as HTMLButtonElement).hidden=attack;
  (el('attackConfirm') as HTMLButtonElement).hidden=!attack;
  el('targetCardOdds').hidden=!attack;el('targetCardSides').hidden=!attack;el('targetCardNote').hidden=!attack;
  if(attack){
    const key=`attack|${unit.id}|${unit.position.x},${unit.position.y}|${unit.damage}|${target.x},${target.y}`;
    if(key!==targetCardKey){
      const html=attackCardContent(unit,target);
      if(!html){hideTargetCard();return;}
      el('targetCardHead').innerHTML=html.head;
      el('targetCardSub').innerHTML='';
      el('targetCardOdds').innerHTML=html.odds;
      const sides=el('targetCardSides');sides.innerHTML=html.sides;sides.hidden=!html.sides;
      el('targetCardNote').textContent=html.note;
      el('targetCardHint').textContent=t('attack.tapAgain');
      el('attackConfirm').setAttribute('aria-label',html.confirmLabel);
      targetCardKey=key;
    }
  }
  const turns=steps===null||group?null:turnsToReach(steps,movementAllowance(unit));
  const escorted=mode.kind==='escort'?escortCandidates(unit).find(u=>u.position.x===target.x&&u.position.y===target.y):undefined;
  const key=attack?targetCardKey:`${mode.kind}|${unit.id}|${unit.position.x},${unit.position.y}|${target.x},${target.y}|${turns}|${escorted?.id??''}`;
  if(!attack&&key!==targetCardKey){
    const html=targetCardHtml({kind:mode.kind as Exclude<OrderModeKind,'attack'>,label:orderLabel(mode.kind),target,turns,
      unit:{name:group?t('group.name',{count:groupUnits().length}):localUnitName(unit,uiLocale()),kind:unit.kind,owner:unit.owner,position:unit.position},
      ...(escorted?{escorted:{name:localUnitName(escorted,uiLocale()),kind:escorted.kind,owner:escorted.owner}}:{})});
    el('targetCardHead').innerHTML=html.head;
    el('targetCardSub').innerHTML=html.sub;
    el('targetCardHint').textContent=html.hint;
    el('orderConfirm').setAttribute('aria-label',html.confirmLabel);
    targetCardKey=key;
  }
  card.hidden=false;
  const status=el('statusLine');
  const mapLeft=canvas.offsetLeft;
  const ring=mode.kind==='go-direction';
  // Short maps (phones in landscape, 320 px wide) cannot hold the full card and the ring: drop the two text lines.
  card.classList.toggle('compact',ring&&status.offsetTop<RING_COMPACT_BELOW);
  const area={width:holder.clientWidth,height:holder.clientHeight,left:mapLeft,bottom:holder.clientHeight-status.offsetTop};
  const size={width:card.offsetWidth,height:card.offsetHeight};
  const centre=(p:Coord)=>({x:mapLeft+p.x*tileSize-cameraX+tileSize/2,y:p.y*tileSize-cameraY+tileSize/2});
  let at:{left:number;top:number};
  if(ring){
    // Go Direction pins the card to the top of the map (rev 7 OrderDirection) and keeps it clear of the whole ring.
    const c=centre(unit.position),reach=ringRadius(tileSize)+22;
    const pinned={left:Math.min(Math.max(c.x-size.width/2,area.left+8),Math.max(area.left+8,area.width-8-size.width)),top:8};
    at=c.y-reach>=pinned.top+size.height+8?pinned:placeTargetCard(c,2*reach,area,size);
  }else at=placeTargetCard(centre(target),tileSize,area,size);
  const left=`${Math.round(at.left)}px`,top=`${Math.round(at.top)}px`;
  if(card.style.left!==left)card.style.left=left;
  if(card.style.top!==top)card.style.top=top;
}
/** In Escort mode, the units that can be chosen; the map dims every other unit. Null outside a picking mode. */
function pickableUnits():ReadonlySet<string>|null {
  if(orderMode?.kind!=='escort')return null;
  const unit=view.ownUnits.find(u=>u.id===orderMode!.unitId);
  return unit?new Set(escortCandidates(unit).map(u=>u.id)):null;
}
/** Units the selected unit may escort: the engine takes any other friendly unit that is not aboard. */
function escortCandidates(unit:Unit):Unit[] {
  return escortCandidatesOf(view.ownUnits,unit.id);
}
/** Go Direction ring: eight 44 px buttons around the unit (rev 7 OrderDirection). An overlay, like the card. */
let directionRingKey='';
/** Patrol: the far end is a pin over the map (rev 7 OrderPatrol), so it reads as a place, not a step. */
function hidePatrolPin():void {
  const pin=el('patrolPin');
  if(!pin.hidden)pin.hidden=true;
}
function showPatrolPin(t:Coord):void {
  const pin=el('patrolPin');
  pin.hidden=false;
  const left=`${Math.round(canvas.offsetLeft+t.x*tileSize-cameraX+tileSize/2)}px`,top=`${Math.round(t.y*tileSize-cameraY+tileSize/2)}px`;
  if(pin.style.left!==left)pin.style.left=left;
  if(pin.style.top!==top)pin.style.top=top;
  pin.dataset.at=`${t.x},${t.y}`;
}
function hideDirectionRing():void {
  const ring=el('directionRing');
  if(!ring.hidden)ring.hidden=true;
  directionRingKey='';
}
function showDirectionRing(unit:Unit):void {
  const ring=el('directionRing'),radius=ringRadius(tileSize),t=orderMode?.target??null;
  const selected=t?{x:Math.sign(t.x-unit.position.x),y:Math.sign(t.y-unit.position.y)}:null;
  const key=`${radius}|${selected?`${selected.x},${selected.y}`:''}`;
  if(key!==directionRingKey){
    const focused=(document.activeElement as HTMLElement|null)?.closest<HTMLElement>('#directionRing .dirb')?.dataset.dir;
    ring.innerHTML=directionRingHtml(radius,selected);
    if(focused)ring.querySelector<HTMLElement>(`[data-dir="${focused}"]`)?.focus({preventScroll:true});
    directionRingKey=key;
  }
  ring.hidden=false;
  const left=`${Math.round(canvas.offsetLeft+unit.position.x*tileSize-cameraX+tileSize/2)}px`,top=`${Math.round(unit.position.y*tileSize-cameraY+tileSize/2)}px`;
  if(ring.style.left!==left)ring.style.left=left;
  if(ring.style.top!==top)ring.style.top=top;
}
/** Below this much map height the Go Direction card goes compact. */
const RING_COMPACT_BELOW=420;
/**
 * Pan just far enough that all eight ring buttons can be tapped and the card fits above them.
 * Card heights are estimates (it is not laid out yet); showTargetCard falls back if they are off.
 */
function revealForRing(unit:Unit):void {
  const reach=ringRadius(tileSize)+22+8,bottom=el('statusLine').offsetTop;
  const cardHeight=bottom<RING_COMPACT_BELOW?116:212;
  const maxY=bottom-reach,minY=Math.min(8+cardHeight+8+reach,maxY);
  const minX=reach,maxX=Math.max(reach,canvas.clientWidth-reach);
  const x=unit.position.x*tileSize-cameraX+tileSize/2,y=unit.position.y*tileSize-cameraY+tileSize/2;
  const nx=Math.min(Math.max(x,minX),maxX),ny=Math.min(Math.max(y,minY),maxY);
  if(nx===x&&ny===y)return;
  cameraX+=x-nx;cameraY+=y-ny;
  clamp();paint();
}
function startOrderMode(kind:OrderModeKind,unitId:string,target:Coord|null=null):void {
  stopReplay();
  if(endTurnGrace!==null){uiMessage(t('notice.turnEnded'));return;}
  if(!target&&orderMode?.kind===kind&&orderMode.unitId===unitId){cancelOrderMode();return;}
  orderMode={kind,unitId,target:target?{...target}:null};
  syncOrderModeUi();
  const unit=kind==='go-direction'?view.ownUnits.find(u=>u.id===unitId):undefined;
  if(unit)revealForRing(unit);
  schedulePaint();
}
function cancelOrderMode():void {
  if(!orderMode)return;
  orderMode=null;syncOrderModeUi();schedulePaint();
}
/** The order the current mode would give, for preview and commit. */
function pendingOrder():Unit['order']|null {
  if(!orderMode?.target)return null;
  const unit=view.ownUnits.find(u=>u.id===orderMode!.unitId);
  if(!unit)return null;
  const pos=orderMode.target,origin=unit.position;
  if(orderMode.kind==='escort'){
    const target=view.ownUnits.find(u=>u.id!==unit.id&&!u.aboard&&u.position.x===pos.x&&u.position.y===pos.y);
    return target?{kind:'escort',targetId:target.id}:null;
  }
  if(orderMode.kind==='go-direction')return {kind:'go-direction',direction:{x:Math.sign(pos.x-origin.x),y:Math.sign(pos.y-origin.y)}};
  if(orderMode.kind==='patrol')return {kind:'patrol',from:{...origin},to:{...pos},outbound:true};
  return {kind:'move-to',destination:{...pos}};
}
function commitOrderMode():void {
  if(orderMode?.kind==='attack'){
    const mode=orderMode,unit=view.ownUnits.find(u=>u.id===mode.unitId),t=mode.target;
    if(!t)return;
    orderMode=null;syncOrderModeUi();
    if(unit)stepOrAttack(unit,t);
    return;
  }
  const mode=orderMode,order=pendingOrder();
  if(!mode||!order)return;
  orderMode=null;syncOrderModeUi();
  if(group){giveGroupOrder(order);return;}
  const name=knownUnitName(view,mode.unitId);
  if(dispatch(()=>runMoveToOrders(setOrder(game,mode.unitId,order)),false,t('undo.action.orderFor',{order:orderLabel(mode.kind),unit:name}),{op:'setOrder',unitId:mode.unitId,order}))
    uiMessage(t('notice.orderGiven',{order:orderLabel(mode.kind),unit:name}));
}
function paintOrderPreview():void {
  if(!orderMode)return;
  const unit=view.ownUnits.find(u=>u.id===orderMode!.unitId);
  if(!unit)return;
  if(orderMode.kind==='go-direction')showDirectionRing(unit);
  if(orderMode.kind==='escort')for(const u of escortCandidates(unit))drawCandidate(u.position);
  if(orderMode.kind==='patrol')drawGoalMarker(unit.position.x*tileSize-cameraX,unit.position.y*tileSize-cameraY,MARK.order,true);
  if(orderMode.kind==='attack'){
    const t=orderMode.target;
    if(!t)return;
    drawPathOverlay([unit.position,t],MARK.attack);
    drawGoalMarker(t.x*tileSize-cameraX,t.y*tileSize-cameraY,MARK.attack);
    showTargetCard(unit,t,null);
    return;
  }
  const order=pendingOrder();
  if(!order)return;
  const t=orderMode.target!;
  let path:Coord[]|null=null;
  let steps:number|null=null;
  if(order.kind==='go-direction'){
    path=[unit.position];
    for(let i=1;i<=4;i++)path.push({x:unit.position.x+order.direction.x*i,y:unit.position.y+order.direction.y*i});
  }else if(order.kind==='escort'){
    path=[unit.position,t];
  }else{
    if(seatedNow())path=[unit.position,t];
    else{
      try{path=unitOrderPath(game,{...unit,order});}catch{path=null;}
      if(path&&order.kind==='move-to')steps=path.length-1;
      if(!path)path=[unit.position,t];
    }
  }
  if(path)drawPathOverlay(path,MARK.order);
  // The ring shows the chosen bearing, so Go Direction needs no marker on the next square.
  if(order.kind==='patrol')showPatrolPin(t);
  else if(order.kind!=='go-direction')drawGoalMarker(t.x*tileSize-cameraX,t.y*tileSize-cameraY,MARK.order);
  showTargetCard(unit,t,steps);
}
/** One step onto an adjacent square: a move, or (after the Attack preview) combat or a city assault. */
function stepOrAttack(unit:Unit,pos:Coord):void {
  const cell=view.cells[pos.y*view.width+pos.x];
  const targetCity=cell?.city?.owner!==unit.owner?cell?.city:null;
  const step=unit.aboard?()=>disembarkArmy(game,unit.id,pos):()=>moveUnit(game,unit.id,pos);
  const command:MatchCommand=unit.aboard?{op:'disembarkArmy',armyId:unit.id,to:pos}:{op:'moveUnit',unitId:unit.id,to:pos,protectedCargo:[]};
  if(dispatch(step,false,t('undo.action.move',{unit:localUnitName(unit,uiLocale())}),command)&&targetCity){
    const newlyOwned=view.ownCities.find(c=>c.id===targetCity.id);
    if(newlyOwned){selectedUnit=null;selectedCity=newlyOwned.id;refresh();}
  }
}
function tapTile(pos:Coord,allowPicker=true):void {
  stopReplay();
  if(allowPicker&&zoomToCellForTap(pos))return;
  clearOrderPath();
  if(watching()){
    if(allowPicker&&showCityStack(pos))return;
    if(pos.x<0||pos.y<0||pos.x>=view.width||pos.y>=view.height)return;
    const own=view.ownUnits.filter(u=>!u.aboard&&u.position.x===pos.x&&u.position.y===pos.y);
    const enemies=view.enemies.filter(u=>!u.stale&&u.position.x===pos.x&&u.position.y===pos.y);
    const city=view.cells[pos.y*view.width+pos.x]?.city;
    const candidates=[...own.map(u=>({kind:'unit',id:u.id})),
      ...enemies.map(u=>({kind:'contact',id:u.id})),
      ...(city?[{kind:'city',id:city.id}]:[])];
    const current=candidates.findIndex(c=>c.kind==='unit'&&c.id===selectedUnit||
      c.kind==='contact'&&c.id===spectatorContact||
      c.kind==='city'&&c.id===spectatorCity);
    const chosen=candidates[(current+1)%candidates.length];
    selectedUnit=chosen?.kind==='unit'?chosen.id:null;
    selectedCity=chosen?.kind==='city'&&view.ownCities.some(c=>c.id===chosen.id)?chosen.id:null;
    spectatorContact=chosen?.kind==='contact'?chosen.id:null;
    spectatorCity=chosen?.kind==='city'?chosen.id:null;
    refresh();
    if(chosen){openSelectionPanel();revealSpectatorInspector();}
    return;
  }
  if(orderMode){
    if(pos.x<0||pos.y<0||pos.x>=view.width||pos.y>=view.height)return;
    const unit=view.ownUnits.find(u=>u.id===orderMode!.unitId);
    if(!unit){cancelOrderMode();return;}
    if(orderMode.kind==='escort'&&!view.ownUnits.some(u=>u.id!==unit.id&&!u.aboard&&u.position.x===pos.x&&u.position.y===pos.y)){
      uiMessage(t('notice.escortHint'));return;
    }
    if(orderMode.kind==='attack'&&!attackTargets(view,unit).some(t=>t.at.x===pos.x&&t.at.y===pos.y)){
      uiMessage(t('notice.attackHint'));return;
    }
    if(orderMode.kind==='go-direction'&&pos.x===unit.position.x&&pos.y===unit.position.y){
      uiMessage(t('notice.directionHint'));return;
    }
    if(orderMode.target&&orderMode.target.x===pos.x&&orderMode.target.y===pos.y){commitOrderMode();return;}
    orderMode.target={...pos};
    syncOrderModeUi();schedulePaint();
    return;
  }
  if(pos.x<0||pos.y<0||pos.x>=view.width||pos.y>=view.height)return;
  if(group){group.to={...pos};refresh();openSelectionPanel();return;}
  const embarked=selectedUnit&&!finishedGame()?view.ownUnits.find(u=>u.id===selectedUnit&&u.aboard):null;
  if(embarked&&attackTargets(view,embarked).some(target=>target.at.x===pos.x&&target.at.y===pos.y)){
    startOrderMode('attack',embarked.id,pos);return;
  }
  if(embarked){
    const held=heldBack(embarked);
    if(held){uiMessage(t(held));return;}
    const action=embarked.kind==='fighter'?launchFighter:disembarkArmy;
    let command:MatchCommand;
    if(embarked.kind==='fighter')command={op:'launchFighter',fighterId:embarked.id,to:pos};
    else command={op:'disembarkArmy',armyId:embarked.id,to:pos};
    if(dispatch(()=>action(game,embarked.id,pos),false,t('undo.action.last'),command)){
      uiMessage(t('notice.leftShip',{unit:localUnitName(embarked,uiLocale())}));
    }
    return;
  }
  if(allowPicker&&!productionMap&&showCityStack(pos))return;
  spectatorContact=null;spectatorCity=null;
  const cityHere=view.ownCities.find(c=>c.position.x===pos.x&&c.position.y===pos.y);
  // On the production map a city's square is for its production. Elsewhere a tap on a hidden unit selects it, which brings the units back.
  const units=productionMap&&cityHere?[]:view.ownUnits.filter(u=>!u.aboard&&u.position.x===pos.x&&u.position.y===pos.y);
  if(units.length){
    // Cycling reaches the production screen even when friendly units occupy a city.
    if(cityHere && selectedUnit===units[units.length-1]?.id){
      selectedUnit=null;selectedCity=cityHere.id;refresh();openSelectionPanel();return;
    }
    const last=units.findIndex(u=>u.id===selectedUnit);
    selectedUnit=units[(last+1)%units.length]!.id;
    selectedCity=null;refresh();openSelectionPanel();return;
  }
  const cell=view.cells[pos.y*view.width+pos.x];
  if(selectedUnit&&!finishedGame()){
    const unit=view.ownUnits.find(u=>u.id===selectedUnit);
    if(unit&&Math.max(Math.abs(unit.position.x-pos.x),Math.abs(unit.position.y-pos.y))===1){
      // Plan 3.3: a fight is final, so an enemy beside the unit opens the Attack preview first.
      if(attackTargets(view,unit).some(t=>t.at.x===pos.x&&t.at.y===pos.y)){startOrderMode('attack',unit.id,pos);return;}
      const held=heldBack(unit);
      if(held){uiMessage(t(held));return;}
      if(unit.kind==='fighter'&&cell?.city&&cell.city.owner!==unit.owner){uiMessage(t('notice.fighterOverCity'));return;}
      stepOrAttack(unit,pos);
      return;
    }
  }
  const city=view.ownCities.find(c=>c.position.x===pos.x&&c.position.y===pos.y);
  if(city){selectedCity=city.id;selectedUnit=null;refresh();openSelectionPanel();return;}
  if(cell?.city){selectedCity=null;selectedUnit=null;spectatorCity=cell.city.id;uiMessage(`${cityName(cell.city.id)} · ${cell.city.owner??'neutral'} (read-only)`);refresh();openSelectionPanel();return;}
  // An adjacent tap with an active unit has already taken the move/attack path.
  const contact=view.enemies.find(u=>!u.stale&&u.position.x===pos.x&&u.position.y===pos.y);
  spectatorContact=contact?.id??null;
  selectedCity=null;selectedUnit=null;refresh();
}
function factionTotals(faction:'blue'|'red'):{cities:number;units:number} {
  let cities=0,units=0;
  for(const city of game.cities)if(city.owner===faction)cities++;
  for(const unit of game.units)if(unit.owner===faction)units++;
  return {cities,units};
}
/** The production a city just lost, while that switch is still the next thing Undo reverses. */
function discardedAt(cityId:string):DiscardedProduction|null {
  const top=undoStack.at(-1)?.discarded;
  return top?.cityId===cityId?top:null;
}
let namingShip:string|null=null;
function openShipNameDialog(ship:Unit):void {
  namingShip=ship.id;
  const input=el('shipName') as HTMLInputElement;
  input.value=ship.name??'';
  (el('shipNameDialog') as HTMLDialogElement).showModal();
  input.focus();input.select();
}
el('shipNameCancel').addEventListener('click',()=>(el('shipNameDialog') as HTMLDialogElement).close());
el('shipNameForm').addEventListener('submit',ev=>{
  ev.preventDefault();
  (el('shipNameDialog') as HTMLDialogElement).close();
  const ship=view.ownUnits.find(u=>u.id===namingShip),name=(el('shipName') as HTMLInputElement).value;
  if(ship)dispatch(()=>nameShip(game,ship.id,name),false,t('undo.action.last'),{op:'nameShip',shipId:ship.id,name});
});
function bindInspectorControls(unit:Unit|undefined,city:City|undefined):void {
  const inspector=el('inspector');
  inspector.querySelectorAll<HTMLButtonElement>('.cargoButton').forEach(button=>button.addEventListener('click',()=>{
    selectedUnit=button.dataset.cargo??null;selectedCity=null;refresh();
    uiMessage(t('notice.unloadHint'));
  }));
  if(unit&&(unit.kind==='transport'||unit.kind==='carrier')){
    document.getElementById('loadShipButton')?.addEventListener('click',()=>{
      if(dispatch(()=>loadShip(game,unit.id),false,t('undo.action.last'),{op:'loadShip',shipId:unit.id}))
        uiMessage(t('notice.loading',{unit:localUnitName(unit,uiLocale())}));
    });
    document.getElementById('unloadShipButton')?.addEventListener('click',()=>{
      if(dispatch(()=>unloadShip(game,unit.id),false,t('undo.action.last'),{op:'unloadShip',shipId:unit.id}))
        uiMessage(t('notice.unloading',{unit:localUnitName(unit,uiLocale())}));
    });
  }
  for(const [button,kind] of [['moveToButton','move-to'],['directionButton','go-direction'],['patrolButton','patrol'],['escortButton','escort']] as const){
    document.getElementById(button)?.addEventListener('click',()=>{if(unit)startOrderMode(kind,unit.id);});
  }
  document.getElementById('groupButton')?.addEventListener('click',()=>{if(unit)startGroup(unit);});
  document.getElementById('groupCancel')?.addEventListener('click',()=>{endGroup();uiMessage('');});
  inspector.querySelectorAll<HTMLButtonElement>('button[data-group-order]').forEach(button=>button.addEventListener('click',()=>{
    const kind=button.dataset.groupOrder as Unit['order']['kind'],first=groupUnits()[0];
    if(kind==='move-to'){if(first){uncoverMap();startOrderMode('move-to',first.id);}}
    else giveGroupOrder({kind} as Unit['order']);
  }));
  document.getElementById('nameShipButton')?.addEventListener('click',()=>{if(unit)openShipNameDialog(unit);});
  document.getElementById('continueButton')?.addEventListener('click',()=>{
    // Giving the same order again marks what is beside the unit as seen, so it moves on at once.
    if(unit)dispatch(()=>runMoveToOrders(setOrder(game,unit.id,unit.order)),false,t('undo.action.order',{unit:localUnitName(unit,uiLocale())}),{op:'setOrder',unitId:unit.id,order:unit.order});
  });
  document.getElementById('homeButton')?.addEventListener('click',()=>{
    if(unit&&!goHomeTarget(game,unit)){uiMessage(t('notice.noHomeInReach'));return;}
    if(unit&&dispatch(()=>runMoveToOrders(setOrder(game,unit.id,{kind:'go-home'})),false,t('undo.action.last'),{op:'setOrder',unitId:unit.id,order:{kind:'go-home'}}))
      uiMessage(t('notice.goingHome',{unit:localUnitName(unit,uiLocale())}));
  });
  if(city)inspector.querySelector<HTMLSelectElement>('#flightPath')?.addEventListener('change',event=>{
    const targetId=(event.target as HTMLSelectElement).value||null;
    dispatch(()=>setFlightPath(game,city.id,targetId),false,t('undo.action.last'),{op:'setFlightPath',cityId:city.id,targetId});
  });
  if(city)inspector.querySelectorAll<HTMLButtonElement>('button[data-produce]').forEach(button=>button.addEventListener('click',()=>{
    const kind=button.dataset.produce as UnitType;
    if(city.production===kind)return;
    // Remember what the switch discards, so Selection can say so next to an Undo button.
    const discarded=city.production&&city.progress>0?{cityId:city.id,kind:city.production,progress:city.progress,turns:requiredProductionTurns(city.production,city.firstCycle)}:null;
    const depth=undoStack.length;
    if(dispatch(()=>selectProduction(game,city.id,kind),false,t('undo.action.production',{city:cityName(city.id)}),{op:'selectProduction',cityId:city.id,kind})&&discarded&&undoStack.length>depth){
      undoStack.at(-1)!.discarded=discarded;
      lastInspectorKey='';refresh();
    }
  }));
  document.getElementById('clearCityButton')?.addEventListener('click',()=>{if(city)clearCityOrders(city);});
  document.getElementById('productionUndo')?.addEventListener('click',()=>undo());
  for(const [button,kind] of [['sentryButton','sentry'],['clearButton','none'],['skipButton','skip'],['randomButton','random']] as const){
    const target=document.getElementById(button);
    // Go Random starts moving at once, as Go Home does.
    if(target&&unit)target.addEventListener('click',()=>dispatch(()=>kind==='random'?runMoveToOrders(setOrder(game,unit.id,{kind})):setOrder(game,unit.id,{kind}),false,t('undo.action.order',{unit:localUnitName(unit,uiLocale())}),{op:'setOrder',unitId:unit.id,order:{kind}}));
  }
}
/** Status strip, right side: the round and whose turn it is. Narrow screens drop the word "turn". */
function setStripTurn(round:number,html:string):void {
  el('round').textContent=String(round);
  const turn=el('stripTurn');
  if(turn.innerHTML!==html)turn.innerHTML=html;
}
function stripPlayer(faction:'blue'|'red',waiting=false):string {
  return `<b class="pl pl-${faction}">${text(factionName(faction,uiLocale()))}</b><span class="strip-long"> ${t('strip.turn',{waiting})}</span>`;
}
/** During the End turn grace period the strip names the side that moves next, as the header does. */
function graceStrip():string|null {
  return endTurnGrace!==null?stripPlayer(endTurnGraceOpponent):null;
}
/** An opponent's unit or city on the finished world map, with its cargo, orders or production. */
function revealedBlock(finished:Game):string {
  const unit=finished.units.find(u=>u.id===spectatorContact),city=finished.cities.find(c=>c.id===spectatorCity);
  if(unit)return spectatorUnitBlock(getPlayerView(finished,unit.owner),unit);
  return city?spectatorCityBlock(finished,city):`<p>${t('contact.gone')}</p>`;
}
/** A finished game keeps looking around (cargo, Center) but gives no more orders. */
function closeOrders():void {
  el('inspector').querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(control=>{if(!control.classList.contains('cargoButton')&&!control.classList.contains('xy'))control.disabled=true;});
}
/** The result in Overview and in the game-over dialog, for the person playing `you`; hidden while the game runs (null). */
function showResult(finished:Game|null,you:FactionId):void {
  const outcome=finished?gameOutcome(finished):null,watching=finished?.scenario==='ai-vs-ai';
  el('gameResult').hidden=!finished;
  if(finished&&outcome?.state==='finished'){
    el('gameResultTitle').textContent=t('result.title',{outcome:outcome.winner===null?'draw':watching?`${outcome.winner}Wins`:outcome.winner===you?'won':'lost'});
    el('gameResultDetail').textContent=t(outcome.byRoundLimit?(outcome.winner===null?'result.detail.limitDraw':'result.detail.limitWin'):outcome.winner===null?'result.detail.draw':'result.detail.win');
    el('finalMapField').hidden=watching;
    (el('finalMap') as HTMLSelectElement).value=finalMap;
    el('finalMapOpponent').textContent=t('finalMap.opponent',{side:otherSide(you)});
  }
  // Both sides' statistics go in the game-over dialog of every game. Once a game is finished no more orders are
  // given, so the other side's numbers no longer give anything away. While a game with a human is still running
  // they would, so the Overview panel shows them only for a watched game.
  el('endgameStats').hidden=!finished;
  setHtmlIfChanged(el('endgameStats'),finished?matchStatsHtml(finished):'');
  resultModal.update(!!finished,el('gameResultTitle').textContent??t('result.gameOver'),finished?t('result.modal',{detail:el('gameResultDetail').textContent??'',round:shownRound(finished)}):'');
}
function refreshSeat(seat:LiveStatus):void {
  if(!seat.final)finalMap='world';
  view=seat.final?finalView(seat.final):seat.view;
  revealSpectatorTerrain=false;
  document.body.classList.add('live-match');
  document.body.classList.remove('cvc');
  const showStatus=seat.statusText!==null;
  document.body.classList.toggle('your-turn',seat.yourTurn&&!showStatus);
  // The turn is no longer ours (the match ended, the opponent resigned): a pending End turn has nothing to end.
  if(endTurnGrace!==null&&(!seat.yourTurn||showStatus))cancelEndTurnGrace();
  if(endTurnGrace===null){if(showStatus)showTurnSlot(playerTurnHtml(seat.you==='red'?'blue':'red'),seat.statusText!);else clearTurnSlot();}
  setWaiting(showStatus?t('waiting.status',{status:seat.statusText!}):null,t('waiting.detail'));
  setEndTurnBlocked(!seat.yourTurn||showStatus);
  if(endTurnGrace!==null)syncUndoButton();else (el('undoButton') as HTMLButtonElement).disabled=true;
  if(selectedUnit&&!view.ownUnits.some(u=>u.id===selectedUnit))selectedUnit=null;
  if(spectatorContact&&!view.enemies.some(u=>u.id===spectatorContact&&!u.stale))spectatorContact=null;
  if(spectatorCity&&!view.cells.some(c=>c.city?.id===spectatorCity))spectatorCity=null;
  renderer.invalidateKnowledgeLayer('user-vs-computer',false);
  el('aiSpectator').hidden=true;
  el('spectatorCard').hidden=true;
  const other=seat.you==='red'?'blue':'red';
  setStripTurn(view.round,graceStrip()??(showStatus?stripPlayer(other,true):stripPlayer(seat.you==='red'?'red':'blue')));
  const awaiting=awaitingItems();
  const awaitingUnits=awaiting.filter(i=>i.unit).length,idleCities=awaiting.length-awaitingUnits;
  el('awaitingCount').textContent=String(awaiting.length);
  setEndTurnCount(seat.yourTurn&&!showStatus?awaiting.length:null);
  showOrderStatus(awaiting,seat.yourTurn&&!showStatus);
  syncNextButton(awaitingUnits,idleCities,true);
  syncOrderModeUi();
  el('cityCount').textContent=String(view.ownCities.length);
  el('unitCount').textContent=String(view.ownUnits.length);
  refreshOverview();
  el('scenarioName').title=t('scenario.liveMatch');
  el('scenarioName').textContent=t('scenario.liveMatch.banner');
  el('threatCount').textContent=String(view.enemies.filter(u=>!u.stale).length);
  const unit=view.ownUnits.find(u=>u.id===selectedUnit);
  const city=view.ownCities.find(c=>c.id===selectedCity);
  const inspector=el('inspector');
  const chart=seat.final??chartFor(view);
  const inspectorKey=[
    group?`${group.from.x},${group.from.y},${group.to.x},${group.to.y}|${groupUnits().map(u=>u.id).join(',')}`:'',
    'live',finalMap,!!seat.final,view.round,seat.you,seat.yourTurn,seat.statusText,selectedUnit,selectedCity,spectatorContact,spectatorCity,
    unit?`${unit.spent}|${unit.damage}|${unit.fuel}|${unit.order.kind}|${unit.contactWatch?.stopped??''}|${unit.name??''}|${unit.position.x},${unit.position.y}`:'',
    city?`${city.production}|${city.progress}|${city.firstCycle}|${unitsInCity(view.ownUnits,city).map(u=>`${u.id}:${u.order.kind}`).join(',')}`:'',
  ].join('|');
  if(inspectorKey!==lastInspectorKey){
    lastInspectorKey=inspectorKey;
    if(group)inspector.innerHTML=groupBlock(view,group);
    else if(unit)inspector.innerHTML=selectedUnitBlock(view,unit,false);
    else if((spectatorContact||spectatorCity)&&seat.final&&finalMap==='world')inspector.innerHTML=revealedBlock(seat.final);
    else if(city)inspector.innerHTML=selectedCityBlock(chart,city,{undoAvailable:false,units:unitsInCity(view.ownUnits,city)});
    else inspector.innerHTML='<p>Tap a unit or city to inspect it, or press Next for orders.</p>';
    bindInspectorControls(unit,city);
  }
  const eventsKey=`live|${viewerFaction()}|${showLabMessages}|${view.events.map(e=>e.id).join(',')}`;
  if(eventsKey!==lastEventsKey){
    lastEventsKey=eventsKey;
    el('events').innerHTML=reportsHtml(view,chart,showLabMessages);
  }
  showResult(seat.final,seat.you);
  if(seat.resignOffer)resignOffer.open(t('resign.computer'));
  else resignOffer.close();
  for(const id of ['autoPlay','advanceRounds'])(el(id) as HTMLButtonElement).disabled=true;
  if(seat.final)closeOrders();
  el('observerActions').hidden=true;
  schedulePaint();
  if(!focusedSeat){
    focusedSeat=true;
    const home=view.ownCities[0];
    if(home)focus(home.position);
  }
  if(seat.yourTurn&&!showStatus){
    // Once per turn, so later updates do not move the selection.
    const turn=`${seat.you}:${view.round}:${view.ownCities[0]?.id??''}`;
    if(turn!==startedTurn){startedTurn=turn;selectFirstAwaiting();}
  }
  const note=liveMatch?liveMatch.takeNote():null;
  if(note)uiMessage(note);
}
function refresh():void {
  if(mapCursor&&(mapCursor.x>=view.width||mapCursor.y>=view.height))clearMapCursor();
  if(liveMatch&&seated()){
    document.body.classList.add('live-match');
    const seat=liveMatch.status();
    if(seat){
      refreshSeat(seat);
      return;
    }
    // The seat did not load. The local game stays hidden until the player leaves.
    document.body.classList.remove('your-turn');
    showTurnSlot(text(t('turn.notLoaded')),t('turn.notLoaded.title'));
    return;
  }
  if(!finishedGame())finalMap='world';
  view=spectatorView();
  if(selectedUnit&&!view.ownUnits.some(u=>u.id===selectedUnit))selectedUnit=null;
  if(refreshShouldInvalidateKnowledgeLayer(game.scenario,revealSpectatorTerrain)){
    renderer.invalidateKnowledgeLayer(game.scenario,revealSpectatorTerrain);
  }
  if(spectatorContact&&!view.enemies.some(u=>u.id===spectatorContact&&!u.stale))spectatorContact=null;
  if(spectatorCity&&!view.cells.some(c=>c.city?.id===spectatorCity))spectatorCity=null;
  el('aiSpectator').hidden=game.scenario!=='ai-vs-ai';
  el('spectatorCard').hidden=game.scenario!=='ai-vs-ai';
  el('viewFaction').textContent=
    t('spectator.viewing',{side:game.scenario==='ai-vs-ai'&&spectatorMode==='both'?'both':spectatorMode==='red'?'red':'blue'});
  (el('spectatorSide') as HTMLSelectElement).value=spectatorMode;
  (el('spectatorTerrain') as HTMLInputElement).checked=revealSpectatorTerrain;
  (el('spectatorOrderGoals') as HTMLInputElement).checked=showSpectatorOrderGoals;
  (el('labOrderGoals') as HTMLInputElement).checked=showSpectatorOrderGoals;
  if(game.scenario==='ai-vs-ai'){
    el('spectatorNow').textContent=
      spectatorMode==='both'
        ?t('spectator.now.both',{round:shownRound(game)})
        :t('spectator.now.one',{side:spectatorMode,round:shownRound(game)});
    // Own totals only; never build full PlayerViews just for scorecards.
    const blue=factionTotals('blue'),red=factionTotals('red');
    el('spectatorBlue').textContent=t('spectator.totals',{cities:blue.cities,units:blue.units});
    el('spectatorRed').textContent=t('spectator.totals',{cities:red.cities,units:red.units});
    setHtmlIfChanged(el('spectatorStats'),matchStatsHtml(game));
  }
  setStripTurn(shownRound(game),game.scenario==='ai-vs-ai'?t('strip.observing'):graceStrip()??stripPlayer(game.active==='red'?'red':'blue'));
  document.body.classList.toggle('cvc',game.scenario==='ai-vs-ai');
  el('observerActions').hidden=game.scenario!=='ai-vs-ai';
  clearTurnSlot();
  const awaiting=awaitingItems();
  const awaitingUnits=awaiting.filter(i=>i.unit).length,idleCities=awaiting.length-awaitingUnits;
  el('awaitingCount').textContent=game.scenario==='ai-vs-ai'?'—':String(awaiting.length);
  setEndTurnCount(game.scenario==='ai-vs-ai'?null:awaiting.length);
  showOrderStatus(awaiting,true);
  syncNextButton(awaitingUnits,idleCities,game.scenario!=='ai-vs-ai');
  syncOrderModeUi();syncUndoButton();
  el('cityCount').textContent=String(view.ownCities.length);
  el('unitCount').textContent=String(view.ownUnits.length);
  refreshOverview();
  const policyBanner=game.campaignMap?` · ${aiPolicyLabel(resolveAiPolicy(game)).toLocaleUpperCase(uiLocale())}`:'';
  el('scenarioName').title=game.campaignMap?t('scenario.tooltip',{layout:game.campaignMap.layout,algorithm:game.campaignMap.algorithm??'ellipse-v1',density:game.campaignMap.density??'sparse',size:`${game.width}×${game.height}`,seed:String(game.campaignMap.seed),policy:policyBanner}):'';
  el('scenarioName').textContent=game.campaignMap?t('scenario.campaign',{cvc:game.scenario==='ai-vs-ai',layout:game.campaignMap.layout,seed:String(game.campaignMap.seed),policy:policyBanner}):t('scenario.lab',{scenario:selectKey(game.scenario??'classic-lab')});
  el('threatCount').textContent=String(view.enemies.filter(u=>!u.stale).length);
  const unit=view.ownUnits.find(u=>u.id===selectedUnit);
  const city=view.ownCities.find(c=>c.id===selectedCity);
  const inspector=el('inspector');
  const inspectorKey=[
    group?`${group.from.x},${group.from.y},${group.to.x},${group.to.y}|${groupUnits().map(u=>u.id).join(',')}`:'',
    game.scenario,finalMap,!!finishedGame(),game.round,selectedUnit,selectedCity,spectatorContact,spectatorCity,undoStack.length,
    unit?`${unit.spent}|${unit.damage}|${unit.fuel}|${unit.order.kind}|${unit.contactWatch?.stopped??''}|${unit.name??''}|${unit.position.x},${unit.position.y}`:'',
    city?`${city.production}|${city.progress}|${city.firstCycle}|${unitsInCity(view.ownUnits,city).map(u=>`${u.id}:${u.order.kind}`).join(',')}`:'',
  ].join('|');
  if(inspectorKey!==lastInspectorKey){
    lastInspectorKey=inspectorKey;
    if(group)inspector.innerHTML=groupBlock(view,group);
    else if(unit)inspector.innerHTML=game.scenario==='ai-vs-ai'?spectatorUnitBlock(view,unit):selectedUnitBlock(view,unit);
    else if(city)inspector.innerHTML=game.scenario==='ai-vs-ai'?spectatorCityBlock(game,city):selectedCityBlock(game,city,{discarded:discardedAt(city.id),undoAvailable:!seated(),units:unitsInCity(view.ownUnits,city)});
    else if((spectatorContact||spectatorCity)&&finishedGame()&&finalMap==='world')inspector.innerHTML=revealedBlock(finishedGame()!);
    else if(spectatorContact){
      const enemy=view.enemies.find(u=>u.id===spectatorContact&&!u.stale);
      inspector.innerHTML=enemy?
        `${unitHeading(enemy)}
        <div class="meta">${ownerName(enemy.owner)} · ${text(typeName(enemy.kind))} · ${enemy.position.x},\u00a0${enemy.position.y}</div>
        <p class="hint">${t('contact.hint')}</p>`:
        `<p>${t('contact.gone')}</p>`;
    }
    else if(spectatorCity){
      const index=view.cells.findIndex(c=>c.city?.id===spectatorCity);
      const intel=view.cells[index]?.city;
      const x=index%view.width,y=Math.floor(index/view.width);
      const coastal=[-1,0,1].some(dy=>[-1,0,1].some(dx=>{
        const nx=x+dx,ny=y+dy;
        return nx>=0&&nx<view.width&&ny>=0&&ny<view.height&&view.cells[ny*view.width+nx]?.terrain==='sea';
      }));
      inspector.innerHTML=intel?
        `${cityHeading(intel,coastal,t('city.knownOwner',{owner:intel.owner??'none'}))}
        <p class="stat-note">${t('city.remembered')}</p>`:
        `<p>${t('city.unavailable')}</p>`;
    }
    else inspector.innerHTML=`<p>${t(game.scenario==='ai-vs-ai'?'inspector.empty.observer':'inspector.empty')}</p>`;
    bindInspectorControls(unit,city);
  }
  const eventsKey=`${viewerFaction()}|${showLabMessages}|${view.events.map(e=>e.id).join(',')}`;
  if(eventsKey!==lastEventsKey){
    lastEventsKey=eventsKey;
    el('events').innerHTML=reportsHtml(view,game,showLabMessages);
  }
  const finished=gameOutcome(game).state==='finished';
  showResult(finished?game:null,playerFaction());
  const resignBlocked=hasBlockingClassicResign(game)&&game.scenario!=='ai-vs-ai';
  const pendingComputer=classicResignPendingFor(game,observer);
  if(resignBlocked&&pendingComputer){
    const label=factionName(pendingComputer,uiLocale());
    resignOffer.open(label);
  }else resignOffer.close();
  for(const id of ['autoPlay','advanceRounds']) (el(id) as HTMLButtonElement).disabled=finished||resignBlocked;
  setEndTurnBlocked(finished||resignBlocked);
  if(finished)closeOrders();
  schedulePaint();
}
function pinchPoints(){if(touches.size<2)return null;const [a,b]=[...touches.values()];return pinchGestureSample(a!,b!);}
function beginPinch():void {
  const p=pinchPoints();if(!p)return;
  const rect=canvas.getBoundingClientRect();
  const anchor=pinchWorldAnchor(p.x,p.y,rect.left,rect.top,cameraX,cameraY,tileSize);
  pinch={distance:p.distance,scale:tileSize,worldX:anchor.worldX,worldY:anchor.worldY,zooming:false};
  beginZoomGesture();
  suppressTap=true;down=null;
}
canvas.addEventListener('pointerdown',ev=>{
  if(ev.pointerType==='mouse'&&ev.button!==0)return;
  clearMapCursor();
  // A primary pointer is the only one down, so any other still listed lifted without the page being told. It would turn every later tap into a pinch.
  if(ev.isPrimary){touches.clear();pinch=null;suppressTap=false;down=null;}
  canvas.setPointerCapture(ev.pointerId);
  touches.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
  if(shouldBeginPinch(touches.size)){beginPinch();return;}
  if(shouldSuppressMultiTouch(touches.size)){suppressTap=true;down=null;return;}
  if(suppressTap)return;
  down={id:ev.pointerId,x:ev.clientX,y:ev.clientY,cameraX,cameraY,moved:false};
  // A message stays until the player turns back to the map, then gives the map its room back.
  if(mapMessage)uiMessage('');
  canvas.focus({preventScroll:true});
});
canvas.addEventListener('pointermove',ev=>{
  if(!touches.has(ev.pointerId))return;
  touches.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
  if(pinch&&touches.size===2){
    const p=pinchPoints()!,rect=canvas.getBoundingClientRect();
    // Start zooming from the distance at which the threshold was passed, so the map does not jump.
    if(!pinch.zooming&&exceedsZoomThreshold(pinch.distance,p.distance)){pinch.zooming=true;pinch.distance=p.distance;}
    const frame=pinchFrame({
      worldX:pinch.worldX,worldY:pinch.worldY,
      startScale:pinch.scale,startDistance:pinch.distance,
      midX:p.x,midY:p.y,currentDistance:pinch.zooming?p.distance:pinch.distance,
      rectLeft:rect.left,rectTop:rect.top,
      viewW:canvas.clientWidth,viewH:canvas.clientHeight,
      worldW:view.width,worldH:view.height,
    });
    tileSize=frame.tileSize;cameraX=frame.cameraX;cameraY=frame.cameraY;
    clamp();schedulePaint();return;
  }
  if(!down||down.id!==ev.pointerId)return;
  const dx=ev.clientX-down.x,dy=ev.clientY-down.y;
  const firstMove=!down.moved&&exceedsPanThreshold(dx,dy,ev.pointerType);
  if(firstMove)down.moved=true;
  // One finger, a mouse or a pen drags the map. A second finger turns the drag into a pinch.
  if(down.moved){const next=panCamera(down.cameraX,down.cameraY,dx,dy);cameraX=next.x;cameraY=next.y;clamp();schedulePaint();}
});
function finishPointer(ev:PointerEvent,cancelled:boolean):void {
  if(!touches.has(ev.pointerId))return;
  touches.delete(ev.pointerId);
  if(pinch||suppressTap){
    const endedPinch=!!pinch;
    pinch=null;down=null;
    if(touches.size===0)suppressTap=false;
    if(endedPinch)renderer.commitZoomGesture();
    return;
  }
  if(down?.id===ev.pointerId){
    const tapped=shouldEmitTap({cancelled,moved:down.moved,suppressTap:false,endingPinch:false});
    down=null;
    // A tap on the chart frame around a centred map is not a tap on the map.
    const cell=cellFromPointer(ev);
    if(tapped&&cell.x>=0&&cell.y>=0&&cell.x<view.width&&cell.y<view.height)tapTile(cell);
  }
}
canvas.addEventListener('pointerup',ev=>finishPointer(ev,false));
canvas.addEventListener('pointercancel',ev=>finishPointer(ev,true));
el('fitWorld').addEventListener('click',fitWorld);
for(const type of ['pointerenter','pointermove'] as const)canvas.addEventListener(type,ev=>{
  if(ev.pointerType!=='touch')mapPointer={x:ev.clientX,y:ev.clientY};
});
canvas.addEventListener('pointerleave',ev=>{if(ev.pointerType!=='touch')mapPointer=null;});
// A finger takes over from a mouse or trackpad that was left resting on the map.
document.addEventListener('pointerdown',ev=>{if(ev.pointerType==='touch')mapPointer=null;},true);
canvas.addEventListener('wheel',ev=>{ev.preventDefault();mapPointer={x:ev.clientX,y:ev.clientY};beginZoomGesture();zoom(wheelZoomSteps(ev));},{passive:false});
document.addEventListener('keydown',ev=>{
  if(stackDialog.open||warReportDialog.open||resignOffer.isOpen()||(el('endgameDialog') as HTMLDialogElement).open||gameMenuDialog.open||ev.altKey)return;
  const target=ev.target as HTMLElement;
  if(target.matches('input,textarea,select,[contenteditable="true"]'))return;
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'&&!ev.shiftKey){ev.preventDefault();undo();return;}
  if(ev.ctrlKey||ev.metaKey)return;
  // Tab is Next only while the map has focus and something awaits orders; otherwise it moves focus as usual,
  // and Shift+Tab always leaves the map (rev 7 plan 3.4).
  if(ev.key==='Tab'){
    if(target===canvas&&!ev.shiftKey&&!watching()&&awaitingItems().length){ev.preventDefault();nextAwaiting();}
    return;
  }
  if(target===canvas){
    const delta=cursorKeyDelta(ev.key,ev.shiftKey);
    if(delta){ev.preventDefault();moveMapCursor(delta);return;}
    if((ev.key==='Enter'||ev.key===' ')&&mapCursor){ev.preventDefault();tapTile(mapCursor);return;}
  }
  if(target.matches('button')&&ev.key!=='Escape')return;
  if(ev.key==='n'){nextAwaiting();return;}
  const moves:Record<string,Coord>={ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},
    q:{x:-1,y:-1},e:{x:1,y:-1},z:{x:-1,y:1},c:{x:1,y:1}};
  if(ev.key==='Escape'){
    if(!helpCard.hidden&&helpCard.contains(target)){setHelpOpen(false);el('helpButton').focus();return;}
    clearMapCursor();
    if(orderMode){cancelOrderMode();return;}
    if(group){endGroup();return;}
    selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;refresh();return;
  }
  if(ev.key==='+'||ev.key==='='){beginZoomGesture();zoom(KEY_ZOOM_STEPS);return;}
  if(ev.key==='-'){beginZoomGesture();zoom(-KEY_ZOOM_STEPS);return;}
  const delta=moves[ev.key];if(!delta||!selectedUnit)return;
  const u=view.ownUnits.find(u=>u.id===selectedUnit);if(!u)return;
  ev.preventDefault();tapTile({x:u.position.x+delta.x,y:u.position.y+delta.y},false);
});
// Icons for controls that carry data-icon in the page.
translatePage();
initLanguageMenu(()=>location.reload(),uiMessage);
// Sound: a switch and a volume slider under Settings. The slider keeps its place and is disabled while sound is off.
{
  const on=el('soundOn') as HTMLInputElement,volume=el('soundVolume') as HTMLInputElement;
  const show=():void=>{const now=soundSettings();on.checked=now.enabled;volume.value=String(now.volume);volume.disabled=!now.enabled;};
  show();
  on.addEventListener('change',()=>{setSoundSettings({enabled:on.checked});show();if(on.checked)playCues(['unitBuilt']);});
  // Let go of the slider to hear the new level.
  volume.addEventListener('change',()=>{setSoundSettings({volume:Number(volume.value)});playCues(['unitBuilt']);});
  unlockSoundOnFirstGesture();
}
initGameTabs();
initLabTools(uiMessage);
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(node=>node.insertAdjacentHTML('afterbegin',lineIcon(node.dataset.icon as LineIconName)));
// Help panel: one Help button; the topic follows the panel last in focus (rev 7).
const helpCard=el('helpCard');
let helpTopic:HelpTopic='turns';
function renderHelp():void {
  const help=helpHtml(helpTopic,{observing:watching()});
  el('helpTitle').textContent=help.title;
  el('helpBody').innerHTML=help.body;
}
function setHelpOpen(open:boolean):void {
  if(open)renderHelp();
  helpCard.hidden=!open;
  el('helpButton').setAttribute('aria-expanded',String(open));
  // The panel is not next to its button in the page, so focus goes to its title.
  if(open)el('helpCardTitle').focus({preventScroll:true});
}
function followFocus(ev:Event):void {
  const panel=(ev.target as HTMLElement).closest<HTMLElement>('.panels .panel');
  if(!panel||panel===helpCard)return;
  const topic=topicForPanel(panel.id);
  if(topic===helpTopic)return;
  helpTopic=topic;
  if(!helpCard.hidden)renderHelp();
}
el('panels').addEventListener('pointerdown',followFocus);
el('panels').addEventListener('focusin',followFocus);
el('map').addEventListener('pointerdown',()=>{helpTopic='turns';});
document.querySelector('.bottombar')?.addEventListener('click',ev=>{
  const toggle=(ev.target as HTMLElement).closest<HTMLElement>('.tog[data-panel]');
  // A panel toggle shows that panel, so Help steps aside; it opens on that panel's topic next time.
  if(toggle){helpTopic=topicForPanel(toggle.dataset.panel);setHelpOpen(false);}
});
el('helpButton').addEventListener('click',()=>setHelpOpen(helpCard.hidden));
el('helpClose').addEventListener('click',()=>{setHelpOpen(false);el('helpButton').focus();});
el('helpBody').addEventListener('click',ev=>{
  const link=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-topic]');
  if(!link)return;
  helpTopic=link.dataset.topic as HelpTopic;
  renderHelp();
  el('helpBody').scrollTop=0;
  el('helpCardTitle').focus();
});
el('nextRound').addEventListener('click',()=>{
  if(orderMode||computerTurn!==null)return;
  if(liveMatch&&seated()){
    const seat=liveMatch.status();
    if(!seat)return;
    beginEndTurnGrace(sendLiveEndTurn,seat.you==='red'?'blue':'red');
    return;
  }
  if(game.scenario==='ai-vs-ai'){
    startRoundPlayback(false);
    return;
  }
  beginEndTurnGrace(computerTakesTurn,'red');
});
el('undoEndTurn').addEventListener('click',()=>{undoEndTurn();canvas.focus({preventScroll:true});});
el('zoomIn').addEventListener('click',()=>{beginZoomGesture();zoom(BUTTON_ZOOM_STEPS);});
el('zoomOut').addEventListener('click',()=>{beginZoomGesture();zoom(-BUTTON_ZOOM_STEPS);});
// Selection: a coordinate chip centres the map; Attack does exactly what tapping the target square does.
el('inspector').addEventListener('click',ev=>{
  const control=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-center],button[data-attack]');
  if(!control||control.disabled)return;
  const [x,y]=(control.dataset.center??control.dataset.attack!).split(',').map(Number) as [number,number];
  if(control.dataset.center){focus({x,y});return;}
  if(selectedUnit){startOrderMode('attack',selectedUnit,{x,y});return;}
  cancelOrderMode();
  tapTile({x,y},false);
});
el('events').addEventListener('click',ev=>{
  const chip=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-center]');
  if(chip){const [x,y]=chip.dataset.center!.split(',').map(Number) as [number,number];focus({x,y});return;}
  const link=(ev.target as HTMLElement).closest<HTMLElement>('.report-link');
  if(!link)return;
  const unitId=link.dataset.unit??null,cityId=link.dataset.city??null;
  const at=referenceTarget(view,unitId?{unit:unitId}:{city:cityId??''});
  if(!at){uiMessage(t('notice.noLongerOnMap'));return;}
  cancelOrderMode();
  selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;
  if(unitId){
    if(view.ownUnits.some(u=>u.id===unitId))selectedUnit=unitId;else spectatorContact=unitId;
  }else if(cityId){
    if(view.ownCities.some(c=>c.id===cityId))selectedCity=cityId;else spectatorCity=cityId;
  }
  focus(at);refresh();
});
el('undoButton').addEventListener('click',()=>undo());
(el('labMessages') as HTMLInputElement).checked=showLabMessages;
el('labMessages').addEventListener('change',()=>{
  showLabMessages=(el('labMessages') as HTMLInputElement).checked;
  try{localStorage.setItem(LAB_MESSAGES_KEY,showLabMessages?'1':'0');}catch{/* storage unavailable */}
  refresh();
});
el('nextUnit').addEventListener('click',()=>nextAwaiting());
// Floating panels: bottom-bar toggles, Close buttons and scroll fades.
initPanels();
el('orderConfirm').addEventListener('click',()=>commitOrderMode());
el('attackConfirm').addEventListener('click',()=>commitOrderMode());
el('orderCancel').addEventListener('click',()=>{cancelOrderMode();uiMessage(t('notice.orderCancelled'));});
el('targetCancel').addEventListener('click',()=>{cancelOrderMode();uiMessage(t('notice.orderCancelled'));canvas.focus({preventScroll:true});});
el('directionRing').addEventListener('click',ev=>{
  const button=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-dir]');
  const unit=orderMode?.kind==='go-direction'?view.ownUnits.find(u=>u.id===orderMode!.unitId):undefined;
  if(!button||!unit)return;
  const [dx,dy]=button.dataset.dir!.split(',').map(Number) as [number,number];
  const t={x:unit.position.x+dx,y:unit.position.y+dy};
  // Same rule as the map: a second tap on the chosen bearing confirms.
  if(orderMode!.target&&Math.sign(orderMode!.target.x-unit.position.x)===dx&&Math.sign(orderMode!.target.y-unit.position.y)===dy){commitOrderMode();return;}
  orderMode!.target=t;
  syncOrderModeUi();schedulePaint();
});
el('targetCard').addEventListener('click',ev=>{
  const chip=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-center]');
  if(chip){const [x,y]=chip.dataset.center!.split(',').map(Number) as [number,number];focus({x,y});}
});
el('recenter').addEventListener('click',()=>focus(view.ownUnits.find(u=>u.id===selectedUnit)?.position??view.ownCities[0]?.position??{x:8,y:25}));
function downloadText(filename:string,text:string):void{
  const data=new Blob([text],{type:'application/json'}),url=URL.createObjectURL(data);
  const link=document.createElement('a');link.href=url;link.download=filename;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function syncMenuFromCampaign(campaign:NonNullable<Game['campaignMap']>):void{
  showRecipeInMenu(mapRecipeFromCampaign(campaign));
  applyAiPolicyToMenu(game.aiPolicy);
}
/** The map on screen: the live match's while seated, else the local campaign's; null for a lab game. */
function mapOnScreen():MapRecipe|null{
  if(seated())return liveMatch?.status()?.map??null;
  return game.campaignMap?mapRecipeFromCampaign(game.campaignMap):null;
}
function recipeForCopy():MapRecipe{
  const map=mapOnScreen();
  if(map)return map;
  // A seat from a server that does not send its map has no recipe to offer; never copy the local game's.
  if(seated())throw new Error(t('error.liveSeedUnknown'));
  return currentMenuRecipe();
}
/** Copy seed names the seed it copies when a map is on screen. */
function syncCopySeedLabel():void{
  const map=mapOnScreen();
  el('copyMapSeedValue').textContent=map?` · ${map.seed}`:'';
  // A seat that was not sent its map (Red, or an older server) has no seed or recipe to copy.
  const unknown=seated()&&!map;
  el('thisMapHeading').hidden=unknown;el('thisMapButtons').hidden=unknown;
}
el('exportSave').addEventListener('click',()=>exportGame(game));
function exportGame(game:Game):void {
  const map=game.campaignMap;
  const name=map
    ?`empirata-${map.layout}-seed-${map.seed}-round-${game.round}.json`
    :`empirata-lab-round-${game.round}.json`;
  downloadText(name,exportSave(game));
}
// Outside the playback slice the observer smokes run in a VM (between `let playback` and `resize`).
el('savedGamesList').addEventListener('click',ev=>{
  const button=(ev.target as HTMLElement).closest('button[data-saved]') as HTMLButtonElement|null;
  const action=parseSavedAction(button?.dataset.saved);
  if(!action)return;
  if(action.kind==='load')void loadSlot(action.id);
  else if(action.kind==='delete')deleteSlot(action.id);
  else if(action.kind==='rename')startRename(action.id);
  else if(action.kind==='cancel')endRename(action.id);
  else if(action.kind==='copy')keepCopy();
  else if(action.kind==='menu'){if(savedMenu===action.id)closeSavedMenu(true);else openSavedMenu(action.id);}
});
// The ⋯ menu closes when focus or a press goes anywhere else.
el('savedGamesList').addEventListener('focusout',ev=>{
  if(savedMenu===null)return;
  const next=ev.relatedTarget as Node|null,menu=document.getElementById(savedMenuId(savedMenu));
  if(next&&!menu?.contains(next)&&next!==savedMenuButton(savedMenu))closeSavedMenu(false);
});
document.addEventListener('pointerdown',ev=>{
  if(savedMenu===null)return;
  const target=ev.target as Node,menu=document.getElementById(savedMenuId(savedMenu));
  if(!menu?.contains(target)&&!savedMenuButton(savedMenu)?.contains(target))closeSavedMenu(false);
});
el('savedGamesList').addEventListener('submit',ev=>{
  const form=(ev.target as HTMLElement).closest('form[data-rename]') as HTMLFormElement|null;
  if(!form)return;
  ev.preventDefault();
  finishRename(form.dataset.rename!,(form.elements.namedItem('name') as HTMLInputElement).value);
});
// In a ⋯ menu: arrows, Home and End move between items; Escape closes it; Tab leaves from the ⋯ button.
el('savedGamesList').addEventListener('keydown',ev=>{
  if(savedMenu===null||!(ev.target as HTMLElement).closest('[role="menu"]'))return;
  const items=savedMenuItems(),at=items.indexOf(ev.target as HTMLButtonElement);
  const move:Record<string,number>={ArrowDown:at+1,ArrowUp:at-1,Home:0,End:items.length-1};
  if(ev.key in move){ev.preventDefault();items[(move[ev.key]!+items.length)%items.length]?.focus();}
  else if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();closeSavedMenu(true);}
  else if(ev.key==='Tab')closeSavedMenu(true);
});
// Escape in the name field cancels the rename and leaves the Game menu open.
el('savedGamesList').addEventListener('keydown',ev=>{
  if(ev.key!=='Escape')return;
  const form=(ev.target as HTMLElement).closest('form[data-rename]') as HTMLFormElement|null;
  if(!form)return;
  ev.preventDefault();ev.stopPropagation();
  endRename(form.dataset.rename!);
});
el('matchesLeftList').addEventListener('click',ev=>{
  const action=parseMatchLeftAction((ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-match]')?.dataset.match);
  if(action?.kind==='open')void openMatchLeft(action.id);
  else if(action?.kind==='remove')removeMatchLeft(action.id);
});
el('importSave').addEventListener('click',()=>(el('saveFile') as HTMLInputElement).click());
el('saveFile').addEventListener('change',async()=>{
  const input=el('saveFile') as HTMLInputElement,file=input.files?.[0];if(!file)return;
  pausePlayback();
  try{const loaded=importSave(await file.text());if(loaded.active!=='blue')throw new Error(t('error.importNotBlue'));
    if(seated())throw new Error(t('error.importSeated'));
    rememberReplacedGame();
    resultModal.reset();spectatorContact=null;spectatorCity=null;orderMode=null;game=loaded;selectedUnit=null;selectedCity=null;
    if(loaded.campaignMap)syncMenuFromCampaign(loaded.campaignMap);
    invalidateMapLayer();
    refresh();syncUndoButton();void saveLocally(game);uiMessage(t('notice.imported'));}
  catch(error){uiMessage(error instanceof Error?error.message:t('error.importFailed'));}finally{input.value='';}
});
el('copyMapSeed').addEventListener('click',async()=>{
  try{
    const recipe=recipeForCopy();
    const text=`${formatMapSeedLine(recipe)}\n${serializeMapRecipe(recipe)}`;
    await navigator.clipboard.writeText(text);
    uiMessage(t('notice.seedCopied',{seed:formatMapSeedLine(recipe)}));
  }catch(error){uiMessage(error instanceof Error?error.message:t('error.seedCopy'));}
});
el('exportMapRecipe').addEventListener('click',()=>{
  try{
    const recipe=recipeForCopy();
    downloadText(`empirata-map-${recipe.layout}-${recipe.seed}.json`,serializeMapRecipe(recipe));
    uiMessage(t('notice.recipeExported',{seed:formatMapSeedLine(recipe)}));
  }catch(error){uiMessage(error instanceof Error?error.message:t('error.recipeExport'));}
});
el('importMapRecipe').addEventListener('click',()=>(el('recipeFile') as HTMLInputElement).click());
el('recipeFile').addEventListener('change',async()=>{
  const input=el('recipeFile') as HTMLInputElement,file=input.files?.[0];if(!file)return;
  try{
    const recipe=parseMapRecipe(await file.text());
    applyRecipeToMenu(recipe);
    const loaded=t('notice.recipeLoaded',{seed:formatMapSeedLine(playRecipe(recipe))});
    uiMessage(wasEllipse(recipe.algorithm)?t('notice.ellipseRetired',{notice:loaded}):loaded);
  }catch(error){uiMessage(error instanceof Error?error.message:t('error.recipeLoad'));}
  finally{input.value='';}
});
let gameMenuReturnFocus:HTMLElement|null=null;
/**
 * The Play tab's map fields start from the map on screen. While seated that is the match's map, never the
 * local game kept for later; a seat not sent its map (Red) leaves the fields as they are, except that a seed
 * filled in from the local game goes back to Random rather than pass for the match's.
 */
function syncMenuFromMapOnScreen():void{
  if(!seated()){if(game.campaignMap)syncMenuFromCampaign(game.campaignMap);return;}
  const map=mapOnScreen();
  if(map){showRecipeInMenu(map);return;}
  const local=game.campaignMap?mapRecipeFromCampaign(game.campaignMap):null;
  if(local&&seedSource()==='custom'&&(el('campaignSeed') as HTMLInputElement).value===String(local.seed)){
    (el('campaignSeedSource') as HTMLSelectElement).value='random';
    syncCampaignSeedControls();syncMoreOptionsSummary();
  }
}
function openGameMenu():void{
  gameMenuReturnFocus=document.activeElement as HTMLElement;
  syncMenuFromMapOnScreen();
  syncCurrentGameNote();
  cancelDeleteConfirm();renamingSlot=null;savedMenu=null;renderSavedGames();
  cancelRemoveConfirm();renderMatchesLeft();
  el('serviceRecord').innerHTML=serviceRecordHtml(readRecord());
  syncCampaignEmailField();
  syncMoreOptionsSummary();
  syncMatchLinks();
  syncCopySeedLabel();
  if(!gameMenuDialog.open)gameMenuDialog.showModal();
  showGameTab('Play',true);
}
function closeGameMenu():void{if(gameMenuDialog.open)gameMenuDialog.close();}
/** A seat keeps its match on the server; a server match started from a local game leaves that game on the device. */
function syncCurrentGameNote():void{
  // Computer vs computer is always a game on this device, even with a match server.
  const serverStart=liveMatch!==null&&opponentChoice()!=='watch';
  el('currentGameNote').textContent=currentGameNote(seated()?view.round:shownRound(game),seated()?'server':serverStart?'device':shouldKeep(game,currentSlot)?'saved':'undo');
}
/** Email for your turn matters only against another player, or to change it in a match already joined. */
function syncCampaignEmailField():void{
  el('campaignEmailField').hidden=!(opponentChoice()==='human'||seated());
}
document.querySelectorAll<HTMLInputElement>('input[name="campaignOpponent"]')
  .forEach(input=>input.addEventListener('change',()=>{syncCampaignEmailField();syncMoreOptionsSummary();syncCurrentGameNote();}));
for(const id of ['campaignClassicGrade','campaignSize','campaignDensity','campaignRoundLimit','campaignSeedSource','campaignSeed'])
  el(id).addEventListener('change',()=>syncMoreOptionsSummary());
el('gameMenu').addEventListener('click',()=>openGameMenu());
gameMenuDialog.addEventListener('close',()=>{
  if(gameMenuReturnFocus){gameMenuReturnFocus.focus();gameMenuReturnFocus=null;}
});
function startScenario(kind:'close-quarters'|'classic-lab'|'ai-invasion'|'ai-vs-ai'|'ai-skirmish'):void{
  closeGameMenu();
  if(seated()){askToLeave(()=>startScenario(kind));return;}
  rememberReplacedGame();
  pausePlayback();resultModal.reset();spectatorContact=null;spectatorCity=null;observer='blue';spectatorMode='both';orderMode=null;clearMapCursor();game=kind==='ai-skirmish'?makeAiVsAiSkirmishLab():kind==='ai-vs-ai'?makeAiVsAiLab():kind==='ai-invasion'?makeAiInvasionLab():kind==='close-quarters'?makeCloseQuartersLab():makeRulesLab();
  selectedUnit=kind==='ai-invasion'||kind==='ai-vs-ai'||kind==='ai-skirmish'?null:'u1';selectedCity=null;invalidateMapLayer();refresh();focus(kind==='ai-invasion'?{x:76,y:29}:{x:9,y:25});
  void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
  syncUndoButton();
  uiMessage(t('notice.scenarioReady',{scenario:selectKey(game.scenario==='ai-vs-ai'?'ai-vs-ai':kind)}));
}
/** The opponent's label in the interface language (the engine's formatAiPolicyLabel stays English for logs). */
function aiPolicyLabel(policy:AiPolicy):string {
  return policy.kind==='classic-dos'?t('policy.label',{modern:false,grade:policy.grade}):t('policy.label',{modern:true});
}
/**
 * `freshDice`: keep the map but roll new dice, so playing the same map again is not the same game again.
 * `retiredEllipse`: the map asked for came from the retired Ellipse generator, so the notice says this one is Organic.
 * Start says the same when its layout and seed were put in the Play fields from an Ellipse game or recipe.
 */
function startCampaign(layout?:CampaignLayout,seed?:number,mode?:CampaignMode,density?:CityDensity,aiPolicy?:AiPolicy,freshDice=false,size?:MapSize,retiredEllipse=false):void{
  const source=seedSource();
  const chosenMode=mode??(opponentChoice()==='watch'?'ai-vs-ai':'user-vs-computer');
  const chosenDensity=density??(el('campaignDensity') as HTMLSelectElement).value as CityDensity;
  const chosenSize=size??(el('campaignSize') as HTMLSelectElement).value as MapSize;
  const layoutRaw=layout??layoutChoice();
  if(!isCampaignLayout(layoutRaw)||!isCityDensity(chosenDensity)||!isMapSize(chosenSize)){
    uiMessage(t('error.campaignOptions'));return;
  }
  let chosenSeed=seed;
  if(chosenSeed===undefined){
    if(source==='random')chosenSeed=randomCampaignSeed();
    else chosenSeed=parseCampaignSeed((el('campaignSeed') as HTMLInputElement).value)??undefined;
  }
  if(chosenSeed===undefined){uiMessage(t('menu.error.seed',{max:'4294967295'}));return;}
  const fromEllipse=retiredEllipse||(layout===undefined&&seed===undefined&&chosenSize==='standard'&&shownFromEllipse(layoutRaw,chosenSeed));
  const withEllipseNote=(notice:string):string=>fromEllipse?t('notice.ellipseRetired',{notice}):notice;
  closeGameMenu();
  if(seated()&&chosenMode!=='user-vs-computer'){
    askToLeave(()=>startCampaign(layoutRaw,chosenSeed,chosenMode,chosenDensity,aiPolicy,freshDice,chosenSize,fromEllipse));
    return;
  }
  if(liveMatch&&chosenMode==='user-vs-computer'){
    const opponent=opponentChoice()==='human'?'human':'computer';
    const emailRaw=(el('campaignEmail') as HTMLInputElement).value.trim();
    const gradeNumber=Number((el('campaignClassicGrade') as HTMLSelectElement).value);
    const grade=gradeNumber===2?2:1;
    startedTurn='';
    void liveMatch.begin({
      layout:layoutRaw,
      algorithm:PLAY_ALGORITHM,
      density:chosenDensity,
      seed:chosenSeed,
      opponent,
      grade,
      email:emailRaw?emailRaw:null,
    });
    uiMessage(withEllipseNote(t(opponent==='human'?'notice.openingHuman':'notice.openingComputer')));
    return;
  }
  rememberReplacedGame();
  setLayoutChoice(layoutRaw);
  (el('campaignDensity') as HTMLSelectElement).value=chosenDensity;
  (el('campaignSize') as HTMLSelectElement).value=chosenSize;
  (el('campaignSeed') as HTMLInputElement).value=String(chosenSeed);
  if(source!=='random')(el('campaignSeedSource') as HTMLSelectElement).value='custom';
  syncCampaignSeedControls();
  const policy=aiPolicy??readCampaignAiPolicy();
  applyAiPolicyToMenu(policy);
  pausePlayback();resultModal.reset();spectatorContact=null;spectatorCity=null;observer='blue';spectatorMode='both';orderMode=null;clearMapCursor();
  game=makeCampaignMap(layoutRaw,chosenSeed,chosenMode,false,{algorithm:PLAY_ALGORITHM,density:chosenDensity,size:chosenSize,aiPolicy:policy});
  game.playId=newSlotId(Date.now());
  if(freshDice)game.rng={seed:randomCampaignSeed(),draws:0};
  const roundLimit=roundLimitChoice();
  if(roundLimit!==null)game.roundLimit=roundLimit;
  selectedUnit=null;selectedCity=null;invalidateMapLayer();refresh();
  const home=game.cities.find(city=>city.owner==='blue');if(home)focus(home.position);
  selectFirstAwaiting();
  void saveLocally(game).catch(()=>uiMessage(t('notice.localSaveUnavailable')));
  const opponent=aiPolicyLabel(policy);
  syncUndoButton();
  uiMessage(withEllipseNote(t(chosenMode==='ai-vs-ai'?'notice.cvcStarted':'notice.campaignStarted',{layout:layoutRaw,seed:String(chosenSeed),opponent})));
}
el('campaignSeedSource').addEventListener('change',()=>syncCampaignSeedControls());
syncCampaignSeedControls();
el('startCampaign').addEventListener('click',()=>startCampaign());
el('newGame').addEventListener('click',()=>startScenario('close-quarters'));
// Close the Game menu after save actions; starts close themselves after confirm.
const closeMenuIds=['exportSave','importSave','copyMapSeed','exportMapRecipe'];
for(let i=0;i<closeMenuIds.length;i++){
  el(closeMenuIds[i]!).addEventListener('click',()=>closeGameMenu());
}
el('classicGame').addEventListener('click',()=>startScenario('classic-lab'));
el('invasionGame').addEventListener('click',()=>startScenario('ai-invasion'));
el('aiSkirmishGame').addEventListener('click',()=>startScenario('ai-skirmish'));
el('aiVsAiGame').addEventListener('click',()=>startScenario('ai-vs-ai'));
function setOrderGoalsFrom(input:HTMLInputElement):void {
  showSpectatorOrderGoals=input.checked;
  clearOrderPath();
  (el('spectatorOrderGoals') as HTMLInputElement).checked=showSpectatorOrderGoals;
  (el('labOrderGoals') as HTMLInputElement).checked=showSpectatorOrderGoals;
  paint();
}
el('spectatorOrderGoals').addEventListener('change',()=>{
  setOrderGoalsFrom(el('spectatorOrderGoals') as HTMLInputElement);
});
el('labOrderGoals').addEventListener('change',()=>{
  setOrderGoalsFrom(el('labOrderGoals') as HTMLInputElement);
});
el('replayAttacks').addEventListener('click',()=>{
  if(replay){stopReplay();return;}
  cancelOrderMode();setProductionMap(false);
  showAttack(view.attacks??[],0);
});
const warReportDialog=el('warReportDialog') as HTMLDialogElement;
el('warReportButton').addEventListener('click',()=>{
  const ended=finishedGame(),seat=seatedNow(),war=seat&&!ended?seat.war:warFacts(ended??game,viewerFaction());
  if(!war)return;
  // The revealed world is not what the player explored.
  el('warReportBody').innerHTML=warReportHtml(ended&&finalMap==='world'?getPlayerView(ended,playerFaction()):view,war);
  warReportDialog.showModal();
});
el('warReportClose').addEventListener('click',()=>warReportDialog.close());
el('finalMap').addEventListener('change',()=>{
  finalMap=(el('finalMap') as HTMLSelectElement).value as typeof finalMap;
  cancelOrderMode();clearOrderPath();setProductionMap(false);
  selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;
  refresh();
  uiMessage(t('notice.finalMap',{map:finalMap,side:otherSide(playerFaction())}));
});
el('endgameInspect').addEventListener('click',()=>{if(finishedGame())uiMessage(t('notice.finalMap',{map:finalMap,side:otherSide(playerFaction())}));});
el('productionMap').addEventListener('change',()=>{
  setProductionMap((el('productionMap') as HTMLInputElement).checked);
  if(productionMap){cancelOrderMode();clearOrderPath();selectedUnit=null;uiMessage(t('notice.productionMap'));}
  refresh();
});
el('shipList').addEventListener('click',ev=>{
  const chip=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-center]');
  if(chip){const [x,y]=chip.dataset.center!.split(',').map(Number) as [number,number];focus({x,y});return;}
  const id=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-ship]')?.dataset.ship;
  const ship=view.ownUnits.find(u=>u.id===id);
  if(!ship)return;
  cancelOrderMode();
  selectedUnit=ship.id;selectedCity=null;spectatorContact=null;spectatorCity=null;
  focus(ship.position);refresh();openSelectionPanel();
});
el('spectatorTerrain').addEventListener('change',()=>{
  revealSpectatorTerrain=(el('spectatorTerrain') as HTMLInputElement).checked;
  invalidateMapLayer();
  paint();
  uiMessage(t(revealSpectatorTerrain?'notice.terrainShown':'notice.terrainHidden'));
});
el('spectatorSide').addEventListener('change',()=>{
  spectatorMode=(el('spectatorSide') as HTMLSelectElement).value as 'both'|'blue'|'red';
  observer=spectatorMode==='both'?'blue':spectatorMode;
  selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;refresh();
  uiMessage(
    spectatorMode==='both'?t('notice.observingBoth'):t('notice.observingOne',{side:spectatorMode}),
  );
});
el('roundSpeed').addEventListener('change',()=>{
  const speed=Number((el('roundSpeed') as HTMLSelectElement).value);
  roundsPerAdvance=[1,10,50,100].includes(speed)?speed:1;
  el('advanceRoundsLabel').textContent=`+${roundsPerAdvance}`;
  el('advanceRounds').setAttribute('aria-label',t('playback.advanceLabel',{rounds:roundsPerAdvance}));
  uiMessage(t('notice.roundsSelected',{rounds:roundsPerAdvance}));
});
el('advanceRounds').addEventListener('click',()=>startRoundPlayback(false));
el('autoPlay').addEventListener('click',()=>{
  if(playback!==null){pausePlayback();uiMessage(t('notice.paused',{round:shownRound(game)}));return;}
  startRoundPlayback(true);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePlayback();});
el('resultNewGame').addEventListener('click',()=>{
  const ended=finishedGame()??game,map=ended.campaignMap,watching=ended.scenario==='ai-vs-ai';
  if(map)startCampaign(map.layout,map.seed,watching?'ai-vs-ai':'user-vs-computer',map.density,ended.aiPolicy,true,map.size??'standard',wasEllipse(map.algorithm));
  else startScenario(watching?'ai-vs-ai':'close-quarters');
});
el('resultReview').addEventListener('click',()=>resultModal.show());
el('endgameExport').addEventListener('click',()=>exportGame(finishedGame()??game));
el('endgameNewGame').addEventListener('click',()=>el('resultNewGame').click());
el('resultExport').addEventListener('click',()=>exportGame(finishedGame()??game));
new ResizeObserver(resize).observe(canvas);
el('campaignEmail').addEventListener('change',()=>{
  if(!liveMatch)return;
  const raw=(el('campaignEmail') as HTMLInputElement).value.trim();
  void liveMatch.remember(raw?raw:null);
});
async function copyDiagnosticsText():Promise<void>{
  const box=el('diagnosticsText') as HTMLTextAreaElement;
  try{await navigator.clipboard.writeText(box.value);el('diagnosticsStatus').textContent=t('copy.done');}
  catch{box.select();el('diagnosticsStatus').textContent=t('copy.selectText');}
}
el('copyDiagnostics').addEventListener('click',()=>{
  if(!liveMatch)return;
  closeGameMenu();
  void liveMatch.diagnostics().then(report=>{
    (el('diagnosticsText') as HTMLTextAreaElement).value=report;
    el('diagnosticsStatus').textContent=' ';
    (el('diagnosticsDialog') as HTMLDialogElement).showModal();
  });
});
el('diagnosticsCopy').addEventListener('click',()=>{void copyDiagnosticsText();});
// Invite sheet: shown once when this device makes a match for two players.
const inviteDialog=el('inviteDialog') as HTMLDialogElement;
el('inviteShare').hidden=typeof navigator.share!=='function';
function openInvite(link:string):void{
  (el('inviteLink') as HTMLInputElement).value=link;
  el('inviteStatus').textContent='\u00a0';
  if(!inviteDialog.open)inviteDialog.showModal();
}
/** Copies `text`; on failure selects `fallback` so the player can copy it by hand. Says what happened in `status`. */
async function copyLink(text:string,status:HTMLElement,done:string,fallback:HTMLElement):Promise<void>{
  try{await navigator.clipboard.writeText(text);status.textContent=done;}
  catch{
    if(fallback instanceof HTMLInputElement)fallback.select();
    else getSelection()?.selectAllChildren(fallback);
    status.textContent=t('copy.selectLink');
  }
}
el('inviteCopy').addEventListener('click',()=>{
  const box=el('inviteLink') as HTMLInputElement;
  void copyLink(box.value,el('inviteStatus'),t('copy.done'),box);
});
el('inviteShare').addEventListener('click',()=>{
  const url=(el('inviteLink') as HTMLInputElement).value;
  void navigator.share({title:'Empirata',text:t('match.shareText'),url}).catch(()=>{/* closed or refused: the link is still on screen */});
});
el('inviteDone').addEventListener('click',()=>inviteDialog.close());
/** Settings › This match: the link for Red (when this device made the match) and this seat's own link. */
function syncMatchLinks():void{
  const invite=liveMatch&&seated()?liveMatch.inviteLink():null;
  el('inviteRow').hidden=invite===null;
  el('inviteRowLink').textContent=invite??'';
  // Puts back the note that a failed copy replaced with the link.
  translatePage(el('seatRowDetail').parentElement!);
  el('seatRowTitle').textContent=t('match.yourLink',{you:liveMatch?.status()?.you??'blue'});
  el('matchLinkStatus').textContent='\u00a0';
}
el('copyInviteLink').addEventListener('click',()=>{
  const link=liveMatch?.inviteLink();if(!link)return;
  void copyLink(link,el('matchLinkStatus'),t('match.copiedInvite'),el('inviteRowLink'));
});
el('copySeatLink').addEventListener('click',()=>{
  const link=liveMatch?.seatLink();if(!link)return;
  const detail=el('seatRowDetail');
  void copyLink(link,el('matchLinkStatus'),t('match.copiedSeat'),detail).then(()=>{
    // Without a clipboard the link shows in place of the note, selected for copying by hand.
    if(el('matchLinkStatus').textContent===t('copy.selectLink')){detail.textContent=link;getSelection()?.selectAllChildren(detail);}
  });
});
const leaveDialog=el('leaveDialog') as HTMLDialogElement;
let afterLeave:(()=>void)|null=null;
function askToLeave(then:(()=>void)|null=null):void{
  afterLeave=then;
  el('leaveStatus').textContent=' ';
  // A match that never loaded, or a device that stores nothing, leaves only the link to return by.
  translatePage(el('leaveDialog'));
  if(liveMatch?.remembered())el('leaveDetail').textContent=t('match.leaveListed');
  (el('leaveLink') as HTMLInputElement).value=liveMatch?.seatLink()??'';
  leaveDialog.showModal();
}
el('leaveMatch').addEventListener('click',()=>{closeGameMenu();askToLeave();});
el('leaveCopy').addEventListener('click',()=>{
  const box=el('leaveLink') as HTMLInputElement;
  void (async()=>{
    try{await navigator.clipboard.writeText(box.value);el('leaveStatus').textContent=t('copy.done');}
    catch{box.select();el('leaveStatus').textContent=t('copy.selectLink');}
  })();
});
el('leaveCancel').addEventListener('click',()=>{afterLeave=null;leaveDialog.close();});
el('leaveConfirm').addEventListener('click',()=>{
  const then=afterLeave;afterLeave=null;
  leaveDialog.close();
  const listed=liveMatch?.remembered()??false;
  liveMatch?.leave();
  if(then)then();
  else uiMessage(t(listed?'notice.leftMatchListed':'notice.leftMatch'));
});
/** Clears what belongs to one game when the screen moves between local and live play. */
let wasSeated=false;
function syncSeatMode():void{
  const now=seated();
  if(now===wasSeated)return;
  wasSeated=now;
  cancelEndTurnGrace();
  pausePlayback();
  selectedUnit=null;selectedCity=null;spectatorContact=null;spectatorCity=null;orderMode=null;
  undoStack=[];undoCleared=null;replacedGame=null;
  focusedSeat=false;startedTurn='';
  lastInspectorKey='';lastEventsKey='';
  revealSpectatorTerrain=!now;
  resultModal.reset();resignOffer.close();
  invalidateMapLayer();
  if(!now){
    document.body.classList.remove('live-match','your-turn');
    clearTurnSlot();
    setWaiting(null);
  }
}
/** The last server update this seat heard, so the next one sounds only what is new. Null outside a match. */
let heardSeat:SeatMoment|null=null;
function seatResult(seat:LiveStatus):'won'|'lost'|null {
  const outcome=seat.final?gameOutcome(seat.final):null;
  return outcome?.state==='finished'?(outcome.winner===seat.you?'won':'lost'):null;
}
function onMatchChange():void{
  const left=wasSeated&&!seated();
  const seat=liveMatch?.status()??null,moment:SeatMoment|null=seat?{events:seat.view.events,yourTurn:seat.yourTurn,result:seatResult(seat)}:null;
  if(moment)playCues(seatSoundCues(heardSeat,moment));
  heardSeat=moment;
  if(seat?.final)recordWar(warFor(seat.final,seat.you,seat.opponent==='human'?'human':computerOpponent(seat.final)));
  syncSeatMode();
  refresh();
  const invite=liveMatch?liveMatch.takeInvite():null;
  if(invite)openInvite(invite);
  if(left){const home=view.ownCities[0];if(home)focus(home.position);}
  const note=liveMatch?liveMatch.takeNote():null;
  if(note)uiMessage(note);
  else renderUiMessage();
}
async function boot():Promise<void>{
  // Loaded even with a seat, so leaving the match has a local game to return to.
  let hasGame=false;
  try{const saved=await loadLocal();hasGame=saved!==null;if(saved?.active==='blue')game=saved;}catch{hasGame=true;uiMessage(t('notice.autosaveFailed'));}
  try{savedIndex=await listSavedGames();}catch{savedIndex=[];}
  if(savedIndex.length>0)hasGame=true;
  try{const slot=localStorage.getItem(CURRENT_SLOT_KEY);currentSlot=slot&&savedIndex.some(m=>m.id===slot)?slot:null;}catch{currentSlot=null;}
  liveMatch=await attachLiveMatch(onMatchChange);
  if(liveMatch){
    document.body.classList.add('match-server');
    (el('campaignOpponentHuman') as HTMLInputElement).disabled=false;
    el('campaignOpponentHint').hidden=true;
    if(seated()){
      if(hydrated)return;
      hydrated=true;
      syncSeatMode();
      refresh();
      const note=liveMatch.takeNote();
      if(note)uiMessage(note);
      else if(liveMatch.status())uiMessage(t('notice.matchRestored'));
      return;
    }
  }
  if(hydrated)return;hydrated=true;selectedUnit=game.units.some(u=>u.id==='u1'&&u.owner==='blue')?'u1':null;invalidateMapLayer();refresh();focus(game.campaignMap?game.cities.find(c=>c.owner==='blue')?.position??{x:50,y:30}:game.scenario==='ai-invasion'?{x:76,y:29}:{x:9,y:25});
  selectFirstAwaiting();
  if(game.scenario==='ai-vs-ai')uiMessage(t('notice.restored.cvc'));
  else if(game.scenario==='user-vs-computer')uiMessage(t('notice.restored.campaign',{layout:game.campaignMap?.layout??'none'}));
  else if(game.scenario==='ai-invasion')uiMessage(t('notice.restored.invasion'));
  else if(game.scenario==='close-quarters')uiMessage(t('notice.restored.closeQuarters'));
  else uiMessage(t('notice.restored.other'));
  if(game.campaignMap&&resolveAiPolicy(game).kind==='modern-experimental')uiMessage(t('notice.modernPolicy'));
  // A first visit opens on Play, so a new player starts by choosing an opponent and pressing Start.
  if(firstVisit(hasGame)){storeWelcomed();openGameMenu();}
}
void boot();
