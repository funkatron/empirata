# Readout

Displays a value that cannot be tapped: odds, strength, turns left, counts. It reads as one line of text, "**Odds:** Even", with no border, fill or box, so it never looks like a control.

- Markup: `<p class="ro"><b>Odds:</b> <span>Even</span></p>`. Label and value are one line of text sharing a baseline, separated by a single space; the line never wraps.
- Size: 26 px for a key readout (label and value alike).
- Label: bold, `ink`, ending in a colon. Value: Iosevka, `ink`.
- No description by default. Only when a value alone would mislead, add `<p class="ro-desc">` (13 px, `muted`) directly below.
- For several smaller values in a list, use `.kv` rows (label left, value right, hairline between).
