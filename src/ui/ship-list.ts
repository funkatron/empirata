import {STATS,isShip,localUnitName,unitTypeName,type PlayerView} from '../engine/index.js';
import {gameIcon} from './icons.js';
import {coordinateChip,text} from './inspector-panel.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';

/** Overview: the player's ships with type, damage and place (manual p. 50, Ship Report), most damaged first. */
export function shipListHtml(view:Pick<PlayerView,'ownUnits'>):string {
  const share=(ship:PlayerView['ownUnits'][number])=>ship.damage/STATS[ship.kind].hitPoints;
  const ships=view.ownUnits.filter(u=>isShip(u.kind)).sort((a,b)=>share(b)-share(a));
  const heading=`<h3 class="grp">${t('ships.heading',{count:ships.length})}</h3>`;
  if(!ships.length)return `${heading}<p class="hint">${t('ships.none')}</p>`;
  return `${heading}<ul class="ships">${ships.map(ship=>`<li>
    <button type="button" class="nm" data-ship="${text(ship.id)}">${gameIcon(ship.kind,ship.owner,{size:16})}<span>${text(localUnitName(ship,uiLocale()))}</span></button>
    <div class="ship-line"><span>${t('ships.line',{type:unitTypeName(ship.kind,uiLocale()),damage:ship.damage,total:STATS[ship.kind].hitPoints})}</span>${coordinateChip(ship.position)}</div>
  </li>`).join('')}</ul>`;
}
