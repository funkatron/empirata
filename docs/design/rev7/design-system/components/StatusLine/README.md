# StatusLine

One 44 px line at the bottom of the map for modes and waits: targeting, the opponent's turn, computer processing, observer playback. It replaces blocking dialogs. Text balances across at most two lines; a control inside it (Undo end turn, Play) sits at the right and never wraps.

- Class: `.status`; inset `var(--s3)` from the map edges; padding `0 var(--s1) 0 var(--s3)`.
- Lead with the state in bold `ink` (`strong`), then one muted sentence.
- Waiting: start the line with a spinner (`.spin`) when the wait has no known length; add a progress bar (`.meter`, along the bottom edge) with the count in words when it does.
