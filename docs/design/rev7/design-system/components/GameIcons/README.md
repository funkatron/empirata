# GameIcons

Every unit and city icon, in each owner's colour. The shapes are the game's own sprites (see the "Unit and city icons" asset group); only the fill changes with the owner.

- Units: army, fighter, destroyer, transport, submarine, cruiser, carrier, battleship. Cities: inland city and port.
- Fill = owner colour (`player-blue`, `player-red`, `player-green`); unowned cities use `neutral`. Outline and detail stay fixed so the shape reads on land and sea.
- Use them wherever a unit or city is named: inline before a name link (16 px), in lists and cargo slots (24 px), in the production grid (28 px). They are decoration beside a visible name, so mark them `aria-hidden="true"`; give an icon used alone an accessible name.
