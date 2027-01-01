# Arena size and playback

Self-check in offline Chromium on Mushroom 71d8d6c6 plus this patch, core d7b1d62 (identical tree to c61fc97).
No native Telegram or independent comprehension check. Owner removed the first
battle tip. Flow B and requirements 6-M and 13-E retain the reward tip, per-round
1×, saved speed, replay acceleration and unchanged reaction rules.

Run `NODE_ENV=test DATABASE_URL='' node .agent/tasks/arena-scale-speed/check.mjs`
from Mushroom. The runner builds in memory, intercepts every request and uses
test SQLite. Local captures are in `.agent/cache/runs/arena-scale-speed-1798841325099/raw/`.
Each rerun prints its new capture directory.

| Viewport | Frame | Space to control strip | Finding |
|---|---:|---:|---|
| 1498×775 | 154 | 93 | pad.png and hit.png. Before 104/31. Y stayed 446.8 in prefix, prompt, hit and replay. |
| 1498×1080 | 184 | 112 | 96 px between frames |
| 390×844 | 140 | 106 | 49 px between frames |
| 360×640 | 115 | 57 | 6 px clear above pad |
| 320×568 | 96 | 25 | compact.png. 6 px above pad, 8 px below. Replay damage in view. |

The initial layout trial left the size container at display contents, causing
viewport-based sizing. Explicit block layout fixed it. The HUD, highlighted
arrow and sequence remain distinct. The replay shows block, damage and bonuses
above the actors. The reward tip and both result actors were present.
The live skip returned to 600 ms. Selecting 4× switched to 300 ms and persisted
through reload. A recording extended with a real hit exercised the lunge and
effective rates 4×, 6×, 8× at indices 45, 90, 120 with 2× selected and 16×
after selecting 4× at 120. Journal uses its existing controls.

`NODE_ENV=test DATABASE_URL='' node --test tests/web/*.test.js` passed 199/199,
including mocked intervals through live settlement and saved 4×/8× starts.
The [integration report](integration.md) covers the combined server and browser checks.
