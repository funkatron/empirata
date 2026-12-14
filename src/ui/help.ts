import {lineIcon} from './icons.js';
import {t} from './text.js';
import type {UiKey} from '../i18n/catalog.js';

/**
 * Rev 7 Help (HelpSelection, HelpReports, HelpTurns artboards): one Help panel whose topic follows the panel
 * last in focus. Text describes what the game does today; keys follow the current key handler in main.ts.
 */
export type HelpTopic='selection'|'reports'|'turns';

const TOPIC_KEYS:Record<HelpTopic,UiKey>={selection:'help.topic.selection',reports:'help.topic.reports',turns:'help.topic.turns'};
export const HELP_TOPIC_IDS:readonly HelpTopic[]=['selection','reports','turns'];
/** The topic's name in the reader's language. */
export function helpTopicName(topic:HelpTopic):string {
  return t(TOPIC_KEYS[topic]);
}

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
function section(title:UiKey,body:string):string {
  return `<h3>${t(title)}</h3><p>${tight(body)}</p>`;
}
function keys(rows:[UiKey,UiKey][]):string {
  return `<h3>${t('help.keyboard')}</h3><table class="help-keys"><tbody>${rows.map(([k,v])=>`<tr><th scope="row">${t(k)}</th><td>${tight(t(v))}</td></tr>`).join('')}</tbody></table>`;
}
/** The map cursor works for players and observers alike. */
const CURSOR_KEYS:[UiKey,UiKey][]=[
  ['help.key.cursor','help.key.cursor.does'],
  ['help.key.enter','help.key.enter.does'],
];
const PLAY_KEYS:[UiKey,UiKey][]=[
  ['help.key.next','help.key.next.does'],
  ['help.key.undo','help.key.undo.does'],
  ['help.key.move','help.key.move.does'],
  ['help.key.esc','help.key.esc.does'],
  ...CURSOR_KEYS,
];
const sampleChip=`<span class="xy help-xy" aria-hidden="true">${lineIcon('center',{size:16})}37, 38</span>`;

function others(topic:HelpTopic):string {
  const links=HELP_TOPIC_IDS.filter(other=>other!==topic)
    .map(other=>`<button type="button" class="help-topic" data-topic="${other}">${helpTopicName(other)}</button>`).join('');
  return `<h3>${t('help.otherTopics')}</h3><nav class="help-topics" aria-label="${t('help.otherTopics.label')}">${links}</nav>`;
}

/** Title and body of the Help panel for a topic. Observers give no orders, so their Help leaves orders out. */
export function helpHtml(topic:HelpTopic,options:{observing:boolean}):{title:string;body:string} {
  const {observing}=options;
  let body='';
  if(topic==='selection'){
    body=section('help.selection',t('help.selection.body'))
      +`<h3>${t('help.coordinates')}</h3><p>${t('help.coordinates.body',{chip:sampleChip})}</p>`
      +(observing?'':section('help.orders',t('help.orders.body'))
        +keys(PLAY_KEYS));
  }else if(topic==='reports'){
    body=section('help.reports',t('help.reports.body'))
      +section('help.names',t('help.names.body'))
      +section('help.lab',t('help.lab.body'))
      +section('help.overview',t('help.overview.body',{observing}));
  }else{
    body=(observing
      ?section('help.observing',t('help.observing.body'))
      :section('help.yourTurn',t('help.yourTurn.body'))
        +section('help.undo',t('help.undo.body'))
        +section('help.undoEndTurn',t('help.undoEndTurn.body')))
      +section('help.mapControls',t('help.mapControls.body'))
      +keys(observing?[...CURSOR_KEYS,['help.key.zoom','help.key.zoom.does']]:[...PLAY_KEYS,['help.key.zoom','help.key.zoom.does']]);
  }
  return {title:t('help.title',{topic:helpTopicName(topic)}),body:body+others(topic)};
}
