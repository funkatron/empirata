import type {City,PlayerView,Unit,UnitType} from '../engine/index.js';
import {cityName,STATS,unitName} from '../engine/index.js';
import {orderStatus,ownerName,text} from './inspector-panel.js';
import {lineIcon} from './icons.js';

/** Rev 7 stack picker (Picker artboard): things to inspect only. Orders, including Attack, stay in Selection. */
export type StackPick={kind:'city'|'unit'|'contact';id:string};

/** Cell of each unit in the portrait sheets: two columns, four rows. */
const SHEET:Record<UnitType,[number,number]>={army:[0,0],fighter:[1,0],destroyer:[0,1],transport:[1,1],submarine:[0,2],cruiser:[1,2],carrier:[0,3],battleship:[1,3]};
const CITY_ROW:Record<string,number>={blue:0,red:1,green:2,neutral:3};

function thumb(cls:string,col:number,row:number):string {
  return `<span class="thumb ${cls}" style="--col:${col};--row:${row}" aria-hidden="true"></span>`;
}

function pick(choice:StackPick,art:string,name:string,detail:string):string {
  return `<button type="button" class="pick" data-pick="${choice.kind}:${text(choice.id)}">${art}<span>${text(name)}<small>${detail}</small></span></button>`;
}

function unitThumb(unit:Pick<Unit,'kind'|'owner'>):string {
  const [col,row]=SHEET[unit.kind];
  return thumb(`unit-portrait faction-${text(unit.owner)}`,col,row);
}

function lowerFirst(s:string):string{return s.charAt(0).toLowerCase()+s.slice(1);}

/** Title, choices and footer for the units and city on one square. */
export function stackPickerHtml(view:PlayerView,options:{
  city:Pick<City,'id'|'owner'|'position'>;coastal:boolean;own:Unit[];enemies:Pick<Unit,'id'|'kind'|'owner'>[];observing:boolean;
}):{title:string;body:string} {
  const {city,coastal,own,enemies,observing}=options;
  const owned=view.ownCities.find(c=>c.id===city.id);
  const place=coastal?'port':'city';
  const making=owned?` · producing ${owned.production?text(STATS[owned.production].name):'nothing'}`:'';
  const choices=[
    pick({kind:'city',id:city.id},thumb(`unit-portrait place-portrait owner-${text(city.owner??'neutral')}`,coastal?1:0,CITY_ROW[city.owner??'neutral']??3),
      cityName(city.id),`${ownerName(city.owner)} ${place}${making}`),
    ...own.map(u=>pick({kind:'unit',id:u.id},unitThumb(u),unitName(u),
      `${ownerName(u.owner)} ${text(STATS[u.kind].name.toLowerCase())} · ${lowerFirst(orderStatus(view,u))}`)),
    ...enemies.map(u=>pick({kind:'contact',id:u.id},unitThumb(u),unitName(u),
      `${ownerName(u.owner)} ${text(STATS[u.kind].name.toLowerCase())}`)),
  ];
  const hint=observing?'':'<p class="hint">Orders, including Attack, are in Selection.</p>';
  return {
    title:`${cityName(city.id)} · ${city.position.x}, ${city.position.y}`,
    body:`<p>Choose what to inspect.</p>${choices.join('')}<hr class="sel-rule"/><div class="picker-foot"><button type="button" class="picker-cancel" data-pick="cancel">${lineIcon('close',{size:16})}<span>Cancel</span></button>${hint}</div>`,
  };
}

/** Read a choice from a clicked picker button. */
export function parsePick(value:string|undefined):StackPick|'cancel'|null {
  if(value==='cancel')return 'cancel';
  const m=/^(city|unit|contact):(.+)$/.exec(value??'');
  return m?{kind:m[1] as StackPick['kind'],id:m[2]!}:null;
}
