# ToggleButton

Opens and closes a panel from the bottom bar. It shows the panel's own icon and name, the same icon as the panel header, so the panels are told apart by shape and word. The icon is brand gold, like the panel's own title. **On** is the same for every panel: `control-on` fill and a white underline.

- Class: `.btn.tog`, add `.on` and `aria-pressed="true"` when open. Icon then label, inline.
- In a phone bar the three toggles share a row at equal width (`flex: 1 1 0`). Below 340 px, stack the icon over the label (`.vb`) so the row never wraps.
