# Panel

Floating or docked surface for Selection, Reports, Overview and Help. Header: 3 px gold bar, gold icon and title, Close at the right. No Help button and no explanatory note in panels: the one Help control lives in the app header and opens help for the panel in focus.

- Header padding `0 0 0 var(--s4)`; Close is a 44 px icon button flush right.
- Body: `var(--s4)` padding, `var(--s3)` between items.
- Radius `radius-3`. Long content scrolls inside the body and shows a fade edge; the panel never grows past the map.
- Reports: link each unit and city by name (it selects and centers); add one coordinate chip (`.xy`) per report. No separate Inspect link.
- Over the map: 80% opaque with background blur; solid when reduced transparency is requested, and when docked.
- Names carry their icon inline; coordinates carry the Center icon.
- Scrollable body: show a `.fade` on each edge where content is hidden (bottom while more is below, top after scrolling down).
