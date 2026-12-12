import {cityName} from '../engine/index.js';
import type {Coord,FactionId,PlayerView,UnitType} from '../engine/index.js';

/**
 * Keyboard map cursor (rev 7 plan 5.2, step C). Shift plus an arrow key, or Shift plus Q E Z C, moves a cursor
 * square over the map; Enter acts on that square exactly as a tap does. No DOM here, so it is testable in Node.
 */

/** Every sentence the cursor readout can say, in one place for translation. Placeholders are in braces. */
const TEXT={
  position:'{x}, {y}.',
  unexplored:'Unexplored.',
  land:'Land.',
  sea:'Sea.',
  ownedCity:'{owner} city {name}.',
  neutralCity:'Neutral city {name}.',
  unit:'{name}.',
  staleUnit:'{name}, last seen earlier.',
  stack:'{count} units here.',
} as const;
const OWNER:Record<FactionId,string>={blue:'Blue',red:'Red',green:'Green'};

const CURSOR_KEYS:Record<string,Coord>={
  ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},
  // Shift turns the diagonal letters into capitals.
  Q:{x:-1,y:-1},E:{x:1,y:-1},Z:{x:-1,y:1},C:{x:1,y:1},
};

function fill(template:string,values:Record<string,string|number>):string {
  return template.replace(/\{(\w+)\}/g,(whole,key:string)=>key in values?String(values[key]):whole);
}

/** The step a key moves the cursor, or null when the key is not a cursor key. The cursor needs Shift. */
export function cursorKeyDelta(key:string,shift:boolean):Coord|null {
  if(!shift)return null;
  return CURSOR_KEYS[key]??null;
}

/** `from` moved by `delta`, kept on the map. */
export function moveCursor(from:Coord,delta:Coord,width:number,height:number):Coord {
  return {
    x:Math.max(0,Math.min(width-1,from.x+delta.x)),
    y:Math.max(0,Math.min(height-1,from.y+delta.y)),
  };
}

/** Where the cursor appears first: the order target, then the selected unit, then the selected city, then the map centre. */
export function cursorStart(from:{target:Coord|null;unit:Coord|null;city:Coord|null;center:Coord}):Coord {
  return from.target??from.unit??from.city??from.center;
}

type Named={id:string;owner:FactionId;kind:UnitType};

/** What a screen reader hears for the square under the cursor: position, ground, city, then units. */
export function describeCell(view:PlayerView,pos:Coord,unitName:(unit:Named)=>string):string {
  const parts:string[]=[fill(TEXT.position,{x:pos.x,y:pos.y})];
  const cell=view.cells[pos.y*view.width+pos.x];
  if(!cell||cell.terrain===null){
    parts.push(TEXT.unexplored);
    return parts.join(' ');
  }
  parts.push(cell.terrain==='sea'?TEXT.sea:TEXT.land);
  if(cell.city){
    const name=cityName(cell.city.id);
    parts.push(cell.city.owner?fill(TEXT.ownedCity,{owner:OWNER[cell.city.owner],name}):fill(TEXT.neutralCity,{name}));
  }
  const here=(at:Coord)=>at.x===pos.x&&at.y===pos.y;
  const own=view.ownUnits.filter(unit=>!unit.aboard&&here(unit.position));
  const enemies=view.enemies.filter(unit=>here(unit.position));
  for(const unit of own)parts.push(fill(TEXT.unit,{name:unitName(unit)}));
  for(const unit of enemies)parts.push(fill(unit.stale?TEXT.staleUnit:TEXT.unit,{name:unitName(unit)}));
  const count=own.length+enemies.length;
  if(count>1)parts.push(fill(TEXT.stack,{count}));
  return parts.join(' ');
}
