# Mushroom Battles — Game Balance Notes

[Итоги балансировки и команды проверки](../.agent/tasks/balance-pass/report.md) · [Контрольная серия с ботами](../.agent/tasks/balance-pass/ghost-check.md) · [Правила игры](game-requirements.md#6-combat-mechanics)

This document describes the tunable constants that control game feel, the design rationale behind each decision, and a log of balance issues that have been reported and how they were handled.

The goal is to keep the game **competitive but not punishing** — a duel between two players that produces a clear winner within 9 rounds without feeling either grindy or luck-dependent.

---

## 1. Core Game Loop

A **game** (Русский: *Игра*) is a single run between two players (or a player and ghosts/bots). It consists of up to 9 **rounds** (*Раунды*). Each round is a 1v1 **battle** that resolves in up to 150 combat **steps** (*Ходы*).

```
Game = up to 9 Rounds = up to 9 × 150 Steps
```

Terminology — used consistently in code and UI:

| Concept | Code name | UI (RU) | UI (EN) | Meaning |
|---------|-----------|---------|---------|---------|
| **Game** | `game_run` | Игра | Game | Full run of up to 9 rounds |
| **Round** | `round_number` / `currentRound` | Раунд | Round | One 1v1 duel inside a game |
| **Step** | `step` | Ход | Step | One combat turn inside a battle |

---

## 2. Balance Constants

See [shared configuration](../app/shared/config.js) and the [character and item catalog](../app/server/game-data.js).

| Constant | Value | Meaning |
|----------|-------|---------|
| `MAX_ROUNDS_PER_RUN` | **9** | Rounds before the game is force-ended at max rounds |
| `STARTING_LIVES` | **5** | A player is eliminated after losing 5 rounds |
| `STEP_CAP` | **150** | Combat steps before a battle is decided by HP percentage |
| `MAX_ARTIFACT_COINS` | **5** | Initial reference budget (matches `ROUND_INCOME[0]`) |
| `SHOP_OFFER_SIZE` | **5** | Items in the shop each round |
| `ROUND_INCOME` | `[5, 5, 5, 6, 6, 7, 7, 8, 8]` | Coins awarded at the start of each round |
| `GHOST_BUDGET_DISCOUNT` | **0.12** | Discount before grace and minimum bot budget |
| `MAX_STUN_CHANCE` | **35** | Hard cap on stun % (prevents lock-down builds) |
| `DAILY_BATTLE_LIMIT` | **Unlimited** | No daily start cap |

### Why 9 rounds and 5 lives?

A 9-round game with 5 lives gives a deterministic winner: the player who wins the majority of rounds wins the duel. A player must lose 5 times before being eliminated, which is mathematically possible but should be uncommon (see grace period below).

With 5 lives, **both players are guaranteed to play at least 5 rounds** even if they lose every one — leaving 4 remaining rounds where the lead can swing. This gives the "losing" side real comeback opportunities.

### Why coin income scales (5→8)?

Each round the coin floor grows, letting players buy stronger artifacts as the game progresses. This is the natural "power curve" of the game — round 9 fights are noticeably more expensive than round 1.

Cumulative income table:

| Round | Income | Cumulative |
|-------|--------|-----------|
| 1 | 5 | 5 |
| 2 | 5 | 10 |
| 3 | 5 | 15 |
| 4 | 6 | 21 |
| 5 | 6 | 27 |
| 6 | 7 | 34 |
| 7 | 7 | 41 |
| 8 | 8 | 49 |
| 9 | 8 | 57 |

---

## 3. Ghost Opponent Budget Rules

See [run-service.js](../app/server/services/run-service.js) — `resolveRound()` → ghost budget calculation.

In a solo run, when the player lacks a real opponent, the system generates a **ghost** snapshot. Ghost difficulty is controlled by a budget — the total coin cost of artifacts the ghost carries. The budget uses a multi-step formula designed to prevent both walkovers and unwinnable matches.

### Formula

```js
const playerSpent = sum of artifact prices in player's current loadout;
const cumulativeIncome = ROUND_INCOME[0..roundNumber];
const graceFactor =
  roundNumber === 1 ? 0.7 :
  roundNumber === 2 ? 0.85 :
  1.0;

const base = min(playerSpent, cumulativeIncome) * (1 - GHOST_BUDGET_DISCOUNT);
const ghostBudget = max(3, floor(base * graceFactor));
```

### What the budget measures

Only generated bots use this purchase allowance. A matching saved opponent
uses the recorded gear. The 12% discount applies before the early-round
multiplier, rounding and floor. Bot presets add two coins of value outside
this allowance. Thus a first-round player with just the free pair can face
a bot with a three-coin allowance plus its own free pair. At the maximum
ninth-round income of 57 the purchase allowance reaches 50. Neither number
predicts the probability of winning.

---

## 4. Starter Loadout

Every character starts round 1 with a **2-item signature preset** — one
signature and one ordinary companion, both free. The rest of
the 3×3 grid (9 cells) starts empty; the player fills it by buying from
the shop with their round-1 income (`ROUND_INCOME[0] = 5` coins).

Presets live in [game-data.js](../app/server/game-data.js) under
`STARTER_PRESETS`:

| Mushroom | Signature item (new) | Existing item |
|---|---|---|
| Thalla (Тхалла) — control/stun | Spore Lash (Споровый Хлыст) | Spore Needle |
| Lomie (Ломиэ) — defensive | Settling Guard (Оседающий Щит) | Bark Plate |
| Axilin (Аксилин) — aggressive | Ferment Phial (Ферментная Фляга) | Spore Needle |
| Kirt (Кирт) — balanced | Measured Strike (Размеренный Удар) | Moss Ring |
| Morra (Морра) — damage/stun | Flash Cap (Вспышка Шляпки) | Sporeblade |
| Dalamar (Даламар) | Entropy Shard | Shock Puff |
| Corven (Корвен) | Last Note | Sporeblade |

Each item costs one coin for budget validation and fills one cell. The
signature at (0,0) is starter-only. Its companion at (1,0) stays in the
shop pool. Ghosts receive their own pair before purchases. Level 5 and 10
variants use the same footprint and cost.

### Why a 2-item preset?

- **Lore anchoring.** Each character enters round 1 with a recognizable
  signature that mirrors its active/passive theme (e.g. Lomie's Settling
  Guard echoes her "Settling Guard" active; Morra's Flash Cap echoes her
  "Flash Cap" active).
- **Room to shop.** Two placed items on a 9-cell grid leave seven empty
  cells — the shop loop is still the main round-1 decision.
- **Balance-safe ghost scaling.** Bot budget in `createRunGhostBudgetPlan()` scales
  with `playerSpent` (the sum of `getArtifactPrice()` over the round-1
  loadout). Two price-1 preset items contribute 2 to
  `playerSpent` before the player buys anything; the ghost scales
  proportionally with no tuning needed.

### Character switches

`startGameRun()` seeds the selected variant when a run starts. Switching characters afterward never overwrites an existing
non-empty loadout — the player's carefully built grid is preserved.

---

## 5. Lives, Rounds, and Elimination

- A player loses **1 life per round they lose** (not per combat step).
- Lives start at `STARTING_LIVES = 5`.
- When a player reaches 0 lives, the game ends with `end_reason = 'max_losses'`.
- When a player completes `MAX_ROUNDS_PER_RUN = 9` rounds without elimination, the game ends with `end_reason = 'max_rounds'`.

### Why lives and not HP?

The "loss counter" model is simpler to explain and display than a damage-scaling HP pool. The grace period (rounds 1-2 easier ghosts) serves the same purpose as Backpack Battles' "early rounds cost less HP": new players aren't punished for unlucky early rolls.

---

## 6. Armor, reactions and the step cap

**Износ брони.** Первые 15 ходов броня работает полностью. На ходах 16–18
удар обходит 10% постоянной защиты, оставшейся после пробивания, затем
ещё по 10 п. п. каждые три хода. На 43-м ходу доля достигает 100%.
Округляем величину износа вниз, отдельно для каждого удара. Например,
при 12 защиты и пробивании 2 на 19-м ходу износ равен 2. Без временного
щита остаётся 8 защиты. Временная броня Ломиэ и Корвен износу не подвержена.
После первого такого удара рядом с ходом появляется «Броня слабеет».
В хронике под целью видна величина износа. Урон и блок уже учитывают её.
Старые записи показывают сохранённые события без пересчёта.

**Реакции в соло.** До четырёх окон. Первое на ходах 2–4, затем минимум
4–6 ходов от фактического окна и 6 секунд воспроизведения при ×2 без автоматического ускорения.
Если в текущем расчёте от 30 ходов, сервер целится четвёртым окном за
последний выбранный интервал до конца, третьим — в середину времени от
второго до этой цели. После ответа прогноз обновляется. Игрок видит только
уже открытые события. На ввод трёх направлений даётся 5,4 с. Успех меняет
урон после блока на +1 или −1, вплоть до нуля. Тайм-аут пропускает только текущее окно.
Переход на ×4/×8 завершает ввод до конца раунда. Рейтинг начисляется один раз за раунд.
Оглушение по-прежнему ограничено 35%.

`STEP_CAP = 150` means a battle can run up to 150 combat steps before being decided by HP percentage. This was raised from 12 (too low — many builds hit the cap without a decisive winner) to 120 during the combat rework, then to 150 after replay auto-speed gained a 4x stage at replay index 120.

When a battle ends via step cap (not death), the replay log and result show **"Лимит ходов исчерпан — X побеждает по здоровью"** ("Step limit reached — X wins on health") to make the tiebreak explicit.

---

## 7. Coin & Shop Rules

- **Purchase cost**: each artifact has a fixed price (1, 2, or 3 coins).
- **Shop refresh**: 1 coin for the first 3 refreshes per round, then 2 coins.
- **Sell refund**: full price if sold in the same round purchased, else half (floor).
- **Non-empty bags** cannot be sold — must first empty them.
- **Carry-over**: unspent coins roll into the next round.

---

## 8. Opponent Mushroom Selection

Ghost opponents cycle through a **round-robin** of the other mushrooms in the run roster per game. This is shuffled once per game (seeded by `gameRunId`) and then cycled by round number, so each opponent mushroom is seen before any repeats.

```js
opponentMushroomIds = mushrooms.filter(m => m.id !== playerMushroomId);
shuffledOrder = shuffle(opponentMushroomIds, seed: gameRunId);
opponentThisRound = shuffledOrder[(roundNumber - 1) % shuffledOrder.length];
```

This guarantees variety and prevents the player from fighting the same character twice before completing the cycle. Originally opponents were picked by pure RNG per round, which led to "every opponent is Morra" streaks.

---

## 9. Balance Issues Reported & Handled

### Issue #1: Player loses every round from round 1

**Symptom:** Player with default 2-item starter loadout faces Thalla/Morra ghosts with synergistic 2-coin builds. Loses all 5 rounds in a row. Game ends with 0 wins.

**Root cause:** Ghost budget scaled to `playerSpent * 0.88` with no grace period or cumulative cap. Starter loadout was only 2 coins (40% of budget).

**Fix:**
1. Added grace factor (0.7/0.85/1.0) for rounds 1-3
2. Added cumulative income cap to prevent outlier ghosts
3. Lowered the minimum ghost budget floor from 5 to 3 coins

> **Update (post run-state refactor):** the original fix auto-seeded a
> full 5-coin bot-rolled starter. The current model instead seeds a
> **2-item lore-tied preset** per character (see §4). The ghost scales
> with `playerSpent` (floor 3) so a 2-item preset produces a
> correspondingly weak round-1 ghost without additional tuning.

**Files changed:** [run-service.js](../app/server/services/run-service.js), [player-service.js](../app/server/services/player-service.js), [bot-loadout.js](../app/server/services/bot-loadout.js)

### Issue #2: Ghost opponent was always Morra (or Thalla)

**Symptom:** Repeated fights against the same mushroom, especially Morra. Felt unfair and predictable.

**Root cause:** Per-round RNG was picking mushrooms independently, leading to unlucky streaks. Also, DB lookup for existing snapshots didn't filter by target mushroom, so it returned whatever random player's snapshot first.

**Fix:** Round-robin opponent selection, seeded by `gameRunId`, excluding the player's own mushroom. Each of the 4 opponent mushrooms appears once before any repeats.

**Files changed:** [run-service.js](../app/server/services/run-service.js) — `getRunGhostSnapshot`

### Issue #3: Battle ends with both sides alive ("10/100")

**Symptom:** Replay showed the loser with non-zero HP at battle end. Players thought damage wasn't applied.

**Root cause:** `STEP_CAP = 12` was too low. Many battles hit the cap and were decided by HP percentage tiebreak.

**Fix:**
1. Raised `STEP_CAP` from 12 to 120
2. Added `endReason: 'step_cap' | 'death'` to the battle_end event
3. Replay log shows "Step limit reached — X wins on health" for step-cap endings

**Files changed:** [game-data.js](../app/server/game-data.js), [battle-engine.js](../app/server/services/battle-engine.js), [replay/format.js](../web/src/replay/format.js)

### Issue #4: Legacy 5-coin budget rejected round-2+ loadouts

**Symptom:** Signal ready / save loadout returned 500 "Loadout exceeds 5-coin budget" in round 2+ after the player accumulated items.

**Root cause:** `validateLoadoutItems` enforced a hard 5-coin cap from the legacy single-battle shop, but game runs earn income each round.

**Fix:** Budget for game run loadouts now scales with the current round:

```js
budget = activeRun ? sum(ROUND_INCOME[0..currentRound]) : MAX_ARTIFACT_COINS;
```

**Files changed:** [create-app.js](../app/server/create-app.js), [battle-service.js](../app/server/services/battle-service.js) — `getActiveSnapshot`

### Issue #5: Bags broke grid placement rules

**Symptom:** Bags were placed on the base grid as normal artifacts, taking up cells that should hold combat items.

**Fix:** Bags are placed on the flat bag grid and provide covered cells for artifacts. Artifacts store absolute coordinates; bag membership is derived from overlap, not `bagId`. See [shop-bag-inventory-architecture.md](./shop-bag-inventory-architecture.md) for the current bag system.

### Issue #6: New runs started with items from the previous run — RESOLVED

**Symptom:** Starting a second game showed the previous run's purchased artifacts still sitting in the loadout. The "clean slate on new run" contract was broken.

**Root cause:** `player_artifact_loadouts` was shared across pre-run prep (the legacy `ArtifactsScreen` flow) and live game-run state. `saveArtifactLoadout` wiped `purchased_round` on every save, so the `WHERE purchased_round IS NOT NULL` cleanup in `startGameRun` matched zero rows. Every patch uncovered a new edge case because the two concerns shared one table.

**Fix:** Resolved structurally by the run-state refactor ([loadout-refactor-plan.md](./loadout-refactor-plan.md)). Game runs now live in their own `game_run_loadout_items` table scoped by `(game_run_id, player_id, round_number)`. `startGameRun` seeds round-1 rows directly via `createBotLoadout` and never reads `player_artifact_loadouts`. The legacy table is a self-contained world used only by the legacy single-battle flow. Cross-run leakage is no longer expressible in the schema.

**Verified by:** `tests/game/loadout-refactor.test.js` — `startGameRun does not seed the legacy player_artifact_loadouts table`.

---

## 10. Tuning Guide

When the game feels off, check these levers in order of impact:

1. **`ROUND_INCOME`** — the most powerful lever. Lowering round 1-2 income slows early snowball; raising late-round income speeds up the end-game.
2. **`GHOST_BUDGET_DISCOUNT`** — raise to tilt the game toward the player (more wins), lower toward 0 for competitive parity.
3. **Grace factors** in `createRunGhostBudgetPlan` — controls round 1-2 difficulty independently.
4. **`STARTING_LIVES`** — more lives = longer games, more comeback room, but may feel grindy.
5. **`MAX_ROUNDS_PER_RUN`** — shorter games feel snappier; longer games give more strategic depth.
6. **Artifact prices / bonuses** in [game-data.js](../app/server/game-data.js) — character balancing by buffing/nerfing specific items.

**Principle:** change one lever at a time and observe. Never rebalance multiple interacting systems in a single change without playtesting.

---

## 11. Desired Win Rates (Target Metrics)

When we add telemetry, track these numbers per game:

| Metric | Target | Action if below/above |
|--------|--------|----------------------|
| Round 1 win rate | 60-70% | Too low → reduce the bot multiplier if above the floor. Too high → raise it. |
| Round 5 win rate | 50-55% | Too low → raise round income or widen grace. Too high → buff ghosts mid-game. |
| Games ending round 5 (5 losses) | <20% | Too high → review starting lives or reduce bot multipliers. |
| Games ending round 9 (max rounds) | 30-40% | Too low → STEP_CAP rebalance or ghost power curve. |
| Average rounds per game | 7-8 | Too low → game is too punishing. Too high → too grindy. |

Without telemetry we can't verify these, but they're the numbers to aim for based on roguelike autobattler conventions.
