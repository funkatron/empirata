import type {UnitType} from '../types.js';
import type {DosComputerGrade} from './classic-grades.js';

/** ALG-AI-002 ship mix `0x39A9` [D].
 * Counts are producers (`ES:1810`): owned cities building each type, not living units.
 * Every check overwrites the pick, so a later check wins over an earlier one.
 */
const TYPES:readonly UnitType[]=['army','fighter','destroyer','transport','submarine','cruiser','carrier','battleship'];
export type DosUnitInventory = Readonly<Record<UnitType,number>>;

export function dosShipMixChoice(producers:DosUnitInventory,grade:DosComputerGrade):UnitType {
  if(grade!==1&&grade!==2)throw new Error('Unsupported DOS computer grade.');
  for(const kind of TYPES){
    if(!Number.isSafeInteger(producers[kind])||producers[kind]<0)
      throw new Error('Invalid DOS unit inventory.');
  }
  // `62F0` is set on grade 2.
  const gradeB=grade===2;
  let pick:UnitType='battleship';
  // 6 down to 2: take T when the next type up has at least as many producers.
  for(let type=6;type>=2;type--){
    if(producers[TYPES[type+1]!]>=producers[TYPES[type]!])pick=TYPES[type]!;
  }
  if(producers.battleship===0&&gradeB)pick='battleship';
  if(producers.carrier===0)pick='carrier';
  if(producers.transport<2)pick='transport';
  if(gradeB&&producers.transport!==0&&producers.destroyer===0)pick='destroyer';
  return pick;
}

/** ALG-AI-002 living-unit block ES:15DA (`0x30EB`), derived solely from the acting
 * player's own units in PlayerView. Embarked units remain living inventory.
 * This does not inspect enemy units, undiscovered terrain or hidden cities.
 */
export function dosOwnUnitInventory(view:Pick<import('../types.js').PlayerView,'ownUnits'>):DosUnitInventory {
  const counts:Record<UnitType,number>={army:0,fighter:0,destroyer:0,transport:0,submarine:0,cruiser:0,carrier:0,battleship:0};
  for(const unit of view.ownUnits){
    if(!Object.hasOwn(counts,unit.kind))throw new Error('Invalid unit type in DOS inventory.');
    counts[unit.kind]++;
  }
  return counts;
}
