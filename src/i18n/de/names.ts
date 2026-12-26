// German names of factions, unit types and units (ICU MessageFormat). DRAFT: awaiting review by a native speaker.
// Translator notes:
// - Faction names are used alone ("Blau ist am Zug") and in brackets after a unit, so they never need
//   adjective endings ("Blaue/Blauer/Blaues").
// - {ordinal} is the serial number as digits; German writes ordinals with a full stop ("3.").
// - \u00ad is a soft hyphen: long compounds may break there in narrow tiles, and it is invisible otherwise.
// - {squadron} and {ship} are proper names and stay in English; „…“ are German quotation marks.
import type {NameKey} from '../catalog.js';

export const NAMES_DE={
  'faction.blue':'Blau',
  'faction.red':'Rot',
  'faction.green':'Grün',
  'unitType.army':'Armee',
  'unitType.fighter':'Jäger',
  'unitType.destroyer':'Zerstörer',
  'unitType.transport':'Trans\u00adporter',
  'unitType.submarine':'U-Boot',
  'unitType.cruiser':'Kreuzer',
  'unitType.carrier':'Flugzeug\u00adträger',
  'unitType.battleship':'Schlacht\u00adschiff',
  // "3. Panzergrenadierdivision (Blau)": the German army's word for mechanized infantry. {n} is only needed for
  // English ordinal endings.
  'unit.army':'{ordinal}. Panzer\u00adgrenadier\u00addivision ({faction})',
  // "3. Jagdstaffel „Vipers“ (Rot)".
  'unit.fighter':'{ordinal}. Jagdstaffel „{squadron}“ ({faction})',
  // Navy prefix, ship name, hull code and number: unchanged from English.
  'unit.ship':'{prefix} {ship} ({hull}-{ordinal})',
} as const satisfies Record<NameKey,string>;
