import type {City,PlayerView,Unit,UnitType} from '../engine/index.js';
import {STATS,cityName,localUnitName} from '../engine/index.js';
import {orderStatus,ownedUnitHtml,ownerName,text,typeName} from './inspector-panel.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';
import {lineIcon} from './icons.js';

/** Rev 7 stack picker (Picker artboard): things to inspect only. Orders, including Attack, stay in Selection. */
export type StackPick={kind:'city'|'unit'|'contact';id:string};

/** Cell of each unit in the portrait sheets: two columns, four rows. */
const SHEET:Record<UnitType,[number,number]>={army:[0,0],fighter:[1,0],destroyer:[0,1],transport:[1,1],submarine:[0,2],cruiser:[1,2],carrier:[0,3],battleship:[1,3]};
const CITY_ROW:Record<string,number>={blue:0,red:1,green:2,neutral:3};

function thumb(cls:string,col:number,row:number):string {
  return `<span class="thumb ${cls}" style="--col:${col};--row:${row}" aria-hidden="true"></span>`;
}

function pick(choice:StackPick,art:string,name:string,detail:string,cls='pick'):string {
  return `<button type="button" class="${cls}" data-pick="${choice.kind}:${text(choice.id)}">${art}<span>${text(name)}<small>${detail}</small></span></button>`;
}

function unitThumb(unit:Pick<Unit,'kind'|'owner'>):string {
  const [col,row]=SHEET[unit.kind];
  return thumb(`unit-portrait faction-${text(unit.owner)}`,col,row);
}


/** Title, choices and footer for the units and city on one square. */
export function stackPickerHtml(view:PlayerView,options:{
  city:Pick<City,'id'|'owner'|'position'>;coastal:boolean;own:Unit[];enemies:Pick<Unit,'id'|'kind'|'owner'>[];observing:boolean;
}):{title:string;body:string} {
  const {city,coastal,own,observing}=options;
  // Observing both sides, a unit is in `own` and also seen as a contact: list it once.
  const ownIds=new Set(own.map(u=>u.id));
  const enemies=options.enemies.filter(u=>!ownIds.has(u.id));
  // Cargo follows its ship; anything carried by a ship not on the list goes last.
  const ships=own.filter(u=>!u.aboard);
  const ordered=[...ships.flatMap(ship=>[ship,...own.filter(u=>u.aboard===ship.id)]),...own.filter(u=>u.aboard&&!ships.some(s=>s.id===u.aboard))];
  const unitPick=(u:Unit)=>{
    const ship=u.aboard?own.find(s=>s.id===u.aboard):undefined;
    return pick({kind:'unit',id:u.id},unitThumb(u),localUnitName(u,uiLocale()),
      t('picker.unit',{unit:ownedUnitHtml(u.owner,u.kind),order:orderStatus(view,u,'player','inline'),
        carried:!!u.aboard,ship:ship?text(localUnitName(ship,uiLocale())):'',
        damaged:u.damage>0,damage:u.damage,hits:STATS[u.kind].hitPoints}),
      u.aboard?'pick cargo':'pick');
  };
  const owned=view.ownCities.find(c=>c.id===city.id);
  const making=owned?t('picker.producing',{unit:owned.production?text(typeName(owned.production)):'',nothing:!owned.production}):'';
  const choices=[
    pick({kind:'city',id:city.id},thumb(`unit-portrait place-portrait owner-${text(city.owner??'neutral')}`,coastal?1:0,CITY_ROW[city.owner??'neutral']??3),
      cityName(city.id),t('picker.city',{owner:ownerName(city.owner),port:coastal,producing:making})),
    ...ordered.map(unitPick),
    ...enemies.map(u=>pick({kind:'contact',id:u.id},unitThumb(u),localUnitName(u,uiLocale()),ownedUnitHtml(u.owner,u.kind))),
  ];
  const hint=observing?'':`<p class="hint">${t('picker.hint')}</p>`;
  return {
    title:t('picker.title',{city:cityName(city.id),x:city.position.x,y:city.position.y}),
    body:`<p>${t('picker.choose')}</p>${choices.join('')}<hr class="sel-rule"/><div class="picker-foot"><button type="button" class="picker-cancel" data-pick="cancel">${lineIcon('close',{size:16})}<span>${t('picker.cancel')}</span></button>${hint}</div>`,
  };
}

/** Read a choice from a clicked picker button. */
export function parsePick(value:string|undefined):StackPick|'cancel'|null {
  if(value==='cancel')return 'cancel';
  const m=/^(city|unit|contact):(.+)$/.exec(value??'');
  return m?{kind:m[1] as StackPick['kind'],id:m[2]!}:null;
}
