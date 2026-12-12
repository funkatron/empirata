import {lineIcon} from './icons.js';

/**
 * Rev 7 Help (HelpSelection, HelpReports, HelpTurns artboards): one Help panel whose topic follows the panel
 * last in focus. Text describes what the game does today; keys follow the current key handler in main.ts.
 */
export type HelpTopic='selection'|'reports'|'turns';

export const HELP_TOPICS:Record<HelpTopic,string>={selection:'Selection',reports:'Reports',turns:'Turns and Undo'};

/** Which topic a panel's Help shows. Anything else (map, header, bottom bar) gets Turns and Undo. */
export function topicForPanel(panelId:string|null|undefined):HelpTopic {
  if(panelId==='selectionCard')return 'selection';
  if(panelId==='reportsCard'||panelId==='overviewCard')return 'reports';
  return 'turns';
}

/** Join the last two words so neither stands alone on a line. */
function tight(s:string):string {
  return s.replace(/ (\S+)$/,' $1');
}
function section(title:string,body:string):string {
  return `<h3>${title}</h3><p>${tight(body)}</p>`;
}
function keys(rows:[string,string][]):string {
  return `<h3>Keyboard</h3><table class="help-keys"><tbody>${rows.map(([k,v])=>`<tr><th scope="row">${k}</th><td>${tight(v)}</td></tr>`).join('')}</tbody></table>`;
}
/** The map cursor works for players and observers alike. */
const CURSOR_KEYS:[string,string][]=[
  ['Shift+Arrows','Move the map cursor; Shift+Q E Z C move it diagonally'],
  ['Enter','Act on the cursor square like a tap: select, set a target, or confirm it'],
];
const PLAY_KEYS:[string,string][]=[
  ['Tab, N','Next unit or city awaiting orders. Tab works while the map has focus; Shift+Tab leaves the map'],
  ['Ctrl+Z','Undo, when available (⌘Z on Apple keyboards)'],
  ['Arrows','Move the selected unit; Q E Z C move diagonally'],
  ['Esc','Cancel an order or clear the selection'],
  ...CURSOR_KEYS,
];
const sampleChip=`<span class="xy help-xy" aria-hidden="true">${lineIcon('center',{size:16})}37, 38</span>`;

function others(topic:HelpTopic):string {
  const links=(Object.keys(HELP_TOPICS) as HelpTopic[]).filter(t=>t!==topic)
    .map(t=>`<button type="button" class="help-topic" data-topic="${t}">${HELP_TOPICS[t]}</button>`).join('');
  return `<h3>Other topics</h3><nav class="help-topics" aria-label="Other help topics">${links}</nav>`;
}

/** Title and body of the Help panel for a topic. Observers give no orders, so their Help leaves orders out. */
export function helpHtml(topic:HelpTopic,options:{observing:boolean}):{title:string;body:string} {
  const {observing}=options;
  let body='';
  if(topic==='selection'){
    body=section('Selection','Shows the unit or city you tapped. Tap any unit or city name, in any panel, to select it here.')
      +`<h3>Coordinates</h3><p>Tap a coordinate such as ${sampleChip} to center the map there.</p>`
      +(observing?'':section('Orders','Move To, Patrol, Go Direction and Escort preview on the map first: tap the target, then Confirm on the card beside it or tap the marker again. Go Direction shows eight buttons around the unit, and Escort highlights the units that can be escorted. Esc, Cancel or another command drops the preview, and End turn waits until you decide. Attack previews too: the card shows the odds (Likely, Even or Unlikely) and the strength of both sides. Attack on the card, or a second tap on the target, is final.')
        +keys(PLAY_KEYS));
  }else if(topic==='reports'){
    body=section('Reports','Everything that happened since your last turn, newest first: combat, production, captures and movement problems.')
      +section('Names and places','Tap a unit or city name to select it. Tap a coordinate to center the map where it happened.')
      +section('Lab messages','Turn on Include lab messages to see engine and AI diagnostics. They are off by default.')
      +section('Overview',`Overview counts your cities, active units, visible enemies and ${observing?'shows which side you are viewing':'units awaiting orders'}.${observing?'':' Show order paths draws every standing order on the map.'}`);
  }else{
    body=(observing
      ?section('Observing','Both sides are played by the computer. Play and +N sit in the header, where End turn is when you play: Play runs rounds until you press Pause, and +N advances by the rounds chosen in Overview. The strip under the map shows progress while rounds run. Nothing you inspect changes the game.')
      :section('Your turn','Give orders, then End turn. The number on End turn is how many units and cities still await orders. Next (Tab or N) moves to the next one.')
        +section('Undo','Undo reverses your moves, orders and production changes this turn. Combat is final and clears Undo. So does any move that shows you something new, such as uncharted map or an enemy unit.')
        +section('Undo end turn','After End turn you have three seconds to change your mind, like undoing a sent email. In a live match, your opponent is told only when the three seconds are up. Until then, Undo end turn in the status line (or Undo) gives the turn back with nothing changed. After that the turn is final and cannot be undone.'))
      +section('Map controls','A small triangle in the top-left corner of a square marks your opponent’s units and cities. Fit shows the whole map. Zoom changes scale; Center returns to the selected unit. Use two fingers to pan and pinch, or drag and scroll with a mouse.')
      +keys(observing?[...CURSOR_KEYS,['+ / −','Zoom in and out']]:[...PLAY_KEYS,['+ / −','Zoom in and out']]);
  }
  return {title:`Help · ${HELP_TOPICS[topic]}`,body:body+others(topic)};
}
