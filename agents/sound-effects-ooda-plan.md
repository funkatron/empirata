# Sound effects: OODA plan

## Observe

- Edward asked which would appeal more to players, sound or more statistics, and chose sound.
- His choices: the core set of events; on and quiet by default; the same sounds in watched games; realistic sounds that convey what is happening; build now with stand-ins that recordings can replace.
- The published site is the single-file build (`index.html` only), so sound must work with no extra files.
- Browsers allow audio only after a user gesture. Safari on iPad cannot be tested here.

## Orient

- What to play is a pure question about two game states; how to play it is browser audio. Keep them apart so the first can be unit tested.
- Every local game change goes through `dispatch` in `src/ui/main.ts`: moves, the computer's turn, watched rounds. Loading, undo and new game do not, which is right: they should be silent.
- A player must not learn hidden information from sound: use only reports addressed to their side.
- Watched play can produce hundreds of changes a second: cap per change and cap the queue.

## Decide

- `src/ui/sound-cues.ts`: `soundCues(before, after, listener)` returns up to three cues by priority.
- `src/ui/sound.ts`: Web Audio stand-ins built from noise bursts and tones (shots, blasts, hammer, horn, drum); `RECORDINGS` map for later files; settings in localStorage; context created on first gesture; queue limit 0.6 s.
- Settings: a switch and a volume slider under Game → Settings. The slider keeps its place and is disabled when sound is off.

## Act

- Code as above; English and German labels.
- Tests: `tests/sound-cues.test.mjs`; `smoke/sound.mjs` with the browser's audio replaced by a counter.
- Checked by hand: all nine stand-ins scheduled through real Chromium audio without errors. Nobody has listened to them.

## Not done

- Live matches (0.12.12): a seat has no game state, only its own recent reports and whose turn it is. `seatSoundCues` compares one server update with the next in `onMatchChange`; the first update is silent. No end-of-match sound, because a seat is not told the match is over.
- Recordings (0.12.14): Edward chose one recording per cue from a listening page of CC0 candidates; files are in `public/sounds/` with `CREDITS.txt`, converted to MP3 (Safari does not reliably decode Ogg Vorbis) set to a common loudness (0.12.15: loudest 400 ms window at about -16 LUFS by EBU R128 momentary measure, limiter at -1 dB; peak matching alone left them 9 dB apart). A repeat of a cue fades the earlier instance. No real gunfire or bugle recording was found under CC0. Since 0.12.13 the site is published as a folder, so a recording is an ordinary file: add it under `public/`, copy it in `scripts/copy-assets.mjs`, and name it in `RECORDINGS`.
- Safari and iPad not tested.
