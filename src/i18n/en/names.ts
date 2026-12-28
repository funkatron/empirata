// English names of factions, unit types and units (ICU MessageFormat).
// {ordinal} is the unit's serial number as digits (no grouping); {squadron} and {ship} are
// proper names and stay as they are in every language.
export const NAMES_EN={
  'faction.blue':'Blue',
  'faction.red':'Red',
  'faction.green':'Green',
  'unitType.army':'Army',
  'unitType.fighter':'Fighter',
  'unitType.destroyer':'Destroyer',
  'unitType.transport':'Transport',
  'unitType.submarine':'Submarine',
  'unitType.cruiser':'Cruiser',
  'unitType.carrier':'Carrier',
  'unitType.battleship':'Battleship',
  // "Blue 3rd Mechanized Infantry Division". {n} chooses the ordinal ending; {ordinal} is printed.
  'unit.army':'{faction} {n, selectordinal, one {{ordinal}st} two {{ordinal}nd} few {{ordinal}rd} other {{ordinal}th}} Mechanized Infantry Division',
  // "Red 3rd Fighter Squadron “Vipers”".
  'unit.fighter':'{faction} {n, selectordinal, one {{ordinal}st} two {{ordinal}nd} few {{ordinal}rd} other {{ordinal}th}} Fighter Squadron “{squadron}”',
  // "BNS Fletcher (DD-1)": navy prefix, ship name, hull code and number.
  'unit.ship':'{prefix} {ship} ({hull}-{ordinal})',
} as const;
