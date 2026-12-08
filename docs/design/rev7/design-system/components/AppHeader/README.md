# AppHeader

Fixed slots, left to right: wordmark, Game, Help, End turn. A slot is never emptied: when End turn does not apply it shows the state instead (Red's turn, Observing) as a dashed, disabled control.

- Padding `var(--s3)`; gap `var(--s2)`. Phone (`.hdr.sm`): padding `var(--s2)`, gap `var(--s1)`. Below 340 px the wordmark is visually hidden, the diamond stays.
