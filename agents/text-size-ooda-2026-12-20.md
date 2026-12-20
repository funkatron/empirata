# Text size floor: OODA plan (2026-12-20)

Roadmap item 6, "Accessibility gaps", first slice. Edward chose this item on 2026-12-20.

## Observe

`docs/ACCESSIBILITY.md` lists "Text smaller than 12 px" as a known gap.

`public/styles.css` (the game) has 39 font sizes under 12 px:

- 6 at 10 px, 1 at 10.5 px, 21 at 11 px, 3 at 11.5 px, 1 at 8 px (the version line under the brand on mid-width screens).
- The diagnostics text box uses `font:10px/1.4`.
- Phone-width bottom-bar buttons use 11 px labels in 44 px columns. The count on Next is a 10 px corner badge.

Text drawn on the map canvas:

- `src/ui/map-frame.ts`: coordinate numbers at 10 px and the map name at 11 px.
- `src/ui/render.ts`: the stack count on a square is `max(8, tile × 0.3)` px, so 8 px when squares are 20–26 px wide.

`public/site.css` (the webpage) has nothing under 12 px.

## Orient

- WCAG 2.2 AA sets no minimum size; the project's own bar (ACCESSIBILITY.md) is 12 px. Edward plays on an iPad, where 10–11 px muted text is hard to read.
- The risk is layout. German labels are longer, and the phone bottom bar is already tight. The layout smoke (en and de, phone, tablet and desktop) catches overflow and clipping.
- The `font-size:0` rule is not text; it hides a label visually while screen readers still read it. It stays.

## Decide

1. Raise every CSS text size under 12 px to 12 px. Do not shrink anything else to compensate.
2. On the canvas, draw coordinate numbers and the map name at 12 px, and the stack count at no less than 12 px.
3. Where the layout smoke finds overflow, fix the layout (wrapping, spacing), not the size.
4. Add a unit test that fails on any font size under 12 px in `public/styles.css`, `public/site.css`, the canvas code and the design system (`docs/design/rev7/design-system`: type tokens, `bundle.css`, component previews), other than 0.
5. Update the design system to match (Edward, 2026-12-20): the `hint`, `group-label` and `stacked-label` tokens, `bundle.css`, the GameIcons preview, and a 12 px rule in its README.
6. Remove the gap from ACCESSIBILITY.md and update the roadmap item. Version 0.13.5.

Out of scope for this slice: the light theme and a screen-reader description of the map's contents. Each needs its own plan.

## Act

Checks: `npm test`, `npm run lint`, the full smoke set in en and de, and phone, tablet and desktop screenshots in both languages for a look by eye.

## Follow-up (v0.13.6)

The live check of v0.13.5 found four rules still at 11 px: `.panel .grp`, `.order-grid .vb`, `.tile` and `.game-tab`. Each sets its size in a `font` shorthand after the weight (`font:700 11px/13px …`), and the test only read sizes that came first. The test now takes the first px value after any style or weight, failed on those four rules, and passes after they were raised to 12 px (line height 14 px).
