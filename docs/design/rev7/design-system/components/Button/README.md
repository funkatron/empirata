# Button

The one control shape. Icon then label, one line, at least 44 px tall. Default for most commands; **primary** (gold outline and text on a dark gold tint, `action` on `action-tint`, the same shape as risk) for the turn's main action, at most one per screen region; **risk** (warn) for consequential orders such as Attack.

- Class: `.btn`, `.btn.primary`, `.btn.risk`. Disabled: the `disabled` attribute, never hidden, so positions stay fixed.
- Padding: `0 var(--s3)` (12 px); in bars `0 var(--s3)` at 12 px type; gap icon–label `var(--s2)`.
- Labels never wrap and never shrink. If a row will not fit, change the layout at a breakpoint (stacked label, fewer words), never a second line.
- A count that matters stays on the button (`.count`), for example End turn · 3.
- Minimum size 44 × 44 px: never narrower than tall.
