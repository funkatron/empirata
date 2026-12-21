# Tapping the map opens Selection (v0.13.15)

**Observe.** On a phone, panels start closed. Tapping a city selected it, but its details and orders (Flight path, for example) stayed hidden until the Selection button was pressed.

**Decide.** Edward chose "Open Selection on phone tap", then asked for it at every screen size.

**Act.**
- `openSelectionPanel()` in `src/ui/main.ts` runs when a map tap, or a choice in the stack picker, selects something. It opens Selection through `setPanelOpen`, which already keeps one panel at a time on narrow layouts.
- Taps that aim an order, move, attack, or leave a ship do not call it.
- Smoke: `smoke/ui-behavior.mjs` checks this at 390 and 1194 px.
