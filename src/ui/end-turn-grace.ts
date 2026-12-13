/** How long End turn can be undone before it is final (rev 7 plan 4.2; Edward 2026-12-12: 3 s). */
export const END_TURN_GRACE_MS=3000;

/** The grace period to use: a non-negative number from a browser smoke, else the default. Players always get the default. */
export function endTurnGraceMs(override:unknown):number {
  return typeof override==='number'&&override>=0?override:END_TURN_GRACE_MS;
}
