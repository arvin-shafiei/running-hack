# Sample clip attribution

These clips are bundled only to validate the client-side exercise tracker.
Both are by **Taco Fleur**, from Wikimedia Commons, licensed
**CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0). They were
trimmed to a short window and re-encoded (VP9, audio removed); the derivative
clips here remain under CC BY-SA 4.0.

| File | Source | Author | License |
|---|---|---|---|
| `pushups.webm` | https://commons.wikimedia.org/wiki/File:Interval_Push-ups.webm | Taco Fleur | CC BY-SA 4.0 |
| `jumping-jacks.webm` | https://commons.wikimedia.org/wiki/File:Jumping_jacks_and_burpees.webm | Taco Fleur | CC BY-SA 4.0 |

## Ground truth (for validation)

- `pushups.webm` — 24 s, single person, side view. **3** push-up attempts (slow
  "interval" cadence, ~one every 8 s), of which **2** reach full depth. The
  counter requires the elbow to close past 95° and re-extend past 150°, so it
  reports **2** — the shallow attempt is rejected by design, not missed. Loosen
  `downAngle` only with care: it is what stops a twitch counting as a rep.
- `jumping-jacks.webm` — 20 s. A jumping-jack **+ burpee** circuit:
  roughly **7–8** arms-overhead jumping jacks interleaved with ~4 burpees. The
  segmentation is fuzzy (the athlete chains jacks without always returning fully
  to arms-down), which makes it a deliberately hard case for the open→closed
  heuristic and a good test that burpees are NOT miscounted as jacks.
