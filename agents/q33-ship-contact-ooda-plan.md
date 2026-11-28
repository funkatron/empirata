# Q33 OODA — ship contact masks (2026-11-28)

## Observe

- E3 in `agents/classic-trace-engine-prs-ooda-2026-11-26.md` is the ship contact step. Armies already take an adjacent foreign city and the land attack mask.
- `0x1D50E` on image `145cfaba…`: grade 1 (`62F4` = 0) jumps over the early mask pair, runs `0x1DF56`, may explore, then scans `DS:4BD0` / `DS:4BDC`. An attack hit returns. A turn-away hit sets `dir = (threatDir + rand%3 + 3) & 7` and legalizes. Grade 2 runs the early pair and skips attack when the order byte is 8.
- Mask words match the contact-tables note: `78/87`, `00/EF`, `3F/C0`, `FF/00`, `10/FD`, `FF/00`.

## Orient

- One PR, ALG-AI-001, classic policy only. Grade 1 is the default.
- Do not add `0x1DF56` or the ship explore probe in this PR. Those can steal the step before the masks. Applying the masks whenever a ship already has a step is the staged grade-1 path.
- `0x4B52` returns 1 immediately on grade 1. Legalize already accepts the first chart-passable tile; this PR does not change that probe.

## Decide

- `classicShipContactStep` overrides a chosen ship step. Attack replaces it. Turn-away draws one `rand` and legalizes the veer. Grade 2 go-home skips attack.
- Patch 0.7.8. Golden and the 3-seed campaign will move.

## Act

Branch `cursor/classic-ship-contact-8ab4`. Tests in `tests/alg-ai-001-ship-contact.test.mjs`.
