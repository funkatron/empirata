/**
 * The match rules, as compiled into dist/ by `npm run build`: the same modules the Node match server runs and
 * the tests cover. Their types come from the source, because the build emits no declaration files.
 */
import * as compiled from '../../../dist/multiplayer/multiplayer-match-session.js';
import type * as Source from '../../../src/multiplayer/multiplayer-match-session.js';

export const {
  applyCommand,
  createSession,
  rememberEmail,
  sessionFromStored,
  storedFromSession,
  viewSession,
} = compiled as unknown as typeof Source;
