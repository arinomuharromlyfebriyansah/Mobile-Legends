# RULE 05 — Hero Draft Physics, Composition, Phase Power Curves & Team Dossier

Applies to: `src/data/heroes.ts`, `src/data/heroTactics.ts` (new), `src/data/draftBalance.ts` (new), `src/engine/heroDraft.ts`, `src/engine/draftComposition.ts` (new), `src/engine/teamDossier.ts` (new), `src/engine/liveMatch.ts` (phase edge only), and the draft/dossier UI.
This rule EXTENDS the existing draft system. It must not rewrite or rename what already works.

## 0. What already exists vs what this rule adds

| Already in code (keep, do not rename) | Added by this rule |
|---|---|
| `HeroDef { id, name, roles, archetypes, baseMetaTier, counters, synergizesWith, color }` in `src/types/index.ts` | Separate tactical data per hero: damage type, frontline, CC, wave clear, push power, phase curve, tags |
| `evaluateHeroDraft()` = meta + signature/proficiency + counters + synergy, `advantage = clamp(rawDiff * 0.32, -6.5, 6.5)` | Composition check (structural flaws and strengths) and plan alignment, merged into the same `advantage` |
| `draftAdvantage` added once to `calcLiveEdge()` | Per-phase power curve edge (early/mid/late) inside `calcLiveEdge()` |
| `aiPickOrBanHero()` / `scoreHeroForPick()` | Composition awareness for AI so it does not troll itself |
| Scouting level `m.scoutLevel` (threshold 40 used in `matchView.ts`) | Team Dossier with fog of war by scouting level |

**Semantics that must never change:** `HeroDef.counters` means *"heroes THIS hero counters"* (the engine does `uh.counters.includes(oh.id)` as a user advantage). Never add a field with the opposite meaning (e.g. "heroes that counter me") and never invert existing lists.

## 1. Core Principle and the Numbers That Matter
- In the match sim, `edge = team power - opponent power` is in **OVR points** and is fed through a logistic: fight win probability `1 / (1 + exp(-edge / 4.4))`. So 10 edge = ~91% per fight; 5 edge = ~76%; 0 = 50%. Gold, objectives, and baseline pushes also scale from `edge`.
- Therefore any penalty or bonus is read in **edge points**. A "-15 to -30" penalty would make a fight unwinnable, so it is forbidden. The draft system gets a fixed budget:
  - Total draft-related term (`advantage`, stored as `live.draftAdvantage`) is clamped to **±9**.
  - Phase power-curve edge (live) is clamped to **±3** per phase.
  - A perfect draft against a terrible one can therefore swing ~10-12 OVR points: enough for a 79 OVR team to realistically upset an 89 OVR team, but never an automatic win.
- Raw OVR must not guarantee a result. A flawed draft (no frontline, one-dimensional damage, off-role picks, a plan the comp cannot execute) must visibly lose value, and a sound counter-draft aligned with the chosen game plan must visibly gain value.
- All tuning constants live in **one file**: `src/data/draftBalance.ts`. Do not scatter magic numbers in engine code.

## 2. Data Model

### 2.1 Types (add to `src/types/index.ts`; do not modify `HeroDef`)
```ts
export type DamageType = 'PHYSICAL' | 'MAGIC' | 'TRUE' | 'HYBRID';   // HYBRID counts 50/50 physical/magic
export type HeroTag = 'MOBILE' | 'BURST' | 'ENGAGE';

export interface HeroTactical {
  damageType: DamageType;
  frontline: 0 | 1 | 2;          // 0 none, 1 semi-frontline (bruiser), 2 true frontline (tank)
  cc: 0 | 1 | 2 | 3 | 4 | 5;     // crowd-control quality
  waveClear: 1 | 2 | 3 | 4 | 5;  // minion wave / high-ground defense
  pushPower: 1 | 2 | 3 | 4 | 5;  // turret pressure / split push
  curve: { early: number; mid: number; late: number }; // 0..100 power per game phase
  tags: HeroTag[];
}
```
Phases are the existing `GamePhase = 'early' | 'mid' | 'late'` (early < 300s, mid < 720s, late after; see `getCurrentPhase()`).

### 2.2 Storage: `src/data/heroTactics.ts`
- Export `getHeroTactical(heroId: string): HeroTactical` (pure, memoized). It merges **derived defaults** (below) with **explicit overrides** from `HERO_TACTICAL_OVERRIDES: Record<string, Partial<HeroTactical>>`.
- `heroes.ts` stays untouched, so hero lists and balance data can be reviewed independently.

### 2.3 Required explicit fields and defaults
- **Every hero in `HEROES` MUST have explicit `damageType`, `frontline`, and `cc`** in the overrides. These are well-known facts about a hero's kit; if unsure about a hero, choose the conservative value and list it in the review report (§9.3). Do not invent lore.
- `waveClear`, `pushPower`, `curve`, `tags` are derived by default and overridden only where the hero clearly deviates:
  - Defaults by role: waveClear MID 4, GOLD 3, EXP 3, JGL 2, ROAM 2; pushPower MID 3, GOLD 4, EXP 3, JGL 2, ROAM 1.
  - Curve base `{ early: 65, mid: 70, late: 65 }`, then add offsets per archetype (average the offsets if a hero has several), clamp to 30..98:
    - AGGRO: early +12, mid +4, late -10
    - OBJ: early 0, mid +8, late +2
    - SCALE: early -12, mid 0, late +14
    - PICKOFF: early +6, mid +8, late -4
  - Tags default empty. Add `MOBILE` / `BURST` / `ENGAGE` only where the hero clearly has that identity.
- A hero's tactical values are an abstraction for game balance, not official stats. Never display them as "official".

### 2.4 Validation: `scripts/validate-heroes.ts` + `npm run validate:heroes`
Fails (non-zero exit) if any of these is true:
- A hero in `HEROES` has no override with `damageType`, `frontline`, `cc`.
- An override id does not exist in `HEROES`.
- Any id in `counters` or `synergizesWith` does not exist in `HEROES`, or a hero counters itself.
- A `curve` value is outside 0..100, or an enum value is outside its allowed set.
- Role coverage: at least 6 heroes per role, at least 8 heroes with `frontline === 2` and at least 8 with `damageType === 'MAGIC'` (otherwise the composition rules cannot be satisfied).
It also prints a coverage table (heroes per role, per damage type, per frontline value).

## 3. Composition Evaluator (`src/engine/draftComposition.ts`, pure, no HTML, no DOM)

### 3.1 API
```ts
export type CompFlag =
  | 'NO_FRONTLINE' | 'LOW_FRONTLINE' | 'ONE_DIMENSIONAL_DAMAGE' | 'LOW_CC'
  | 'LOW_WAVECLEAR' | 'OFF_ROLE_PICKS' | 'BALANCED_DAMAGE' | 'STRONG_ENGAGE';

export interface CompositionReport {
  physicalShare: number; magicShare: number; trueShare: number; // sums to 1
  frontlineScore: number;      // sum of frontline over picks
  ccTotal: number;             // sum of cc
  bestWaveClear: number;
  curve: { early: number; mid: number; late: number };  // mean of the picks' curves
  offRolePicks: number;
  flags: { code: CompFlag; edge: number }[];  // edge = this flag's contribution in edge points
  structural: number;          // sum of flag edges, clamped
  planFit: { early: number; mid: number; late: number; total: number };
}
export function evaluateComposition(picks: DraftPickSlot[], plan: GamePlan): CompositionReport;
```
- The engine returns **codes and numbers only**, never display strings. Display text lives in `src/data/draftText.ts` (bilingual via `L(id, en)`, no emoji).
- Partial drafts (fewer than 5 picks) are evaluated on the picks made so far; flags that need a full comp (`NO_FRONTLINE`, `LOW_CC`, `ONE_DIMENSIONAL_DAMAGE`, `LOW_WAVECLEAR`) are only emitted when picks >= 4 (otherwise the live preview would shout about a comp that is still being built).

### 3.2 Flags (initial values, all in `DRAFT_BALANCE`, tuned by the sim in §9)
| Flag | Condition | Edge |
|---|---|---|
| `NO_FRONTLINE` | `frontlineScore === 0` | -3.0 |
| `LOW_FRONTLINE` | `frontlineScore === 1` | -1.5 |
| `ONE_DIMENSIONAL_DAMAGE` | physical share >= 0.9 or magic share >= 0.9 | -2.0 (-2.5 if share is 1.0) |
| `LOW_CC` | `ccTotal <= 5` | -1.5 |
| `LOW_WAVECLEAR` | `bestWaveClear <= 3` | -0.8 |
| `OFF_ROLE_PICKS` | picks where `!hero.roles.includes(role)`: 2 picks / 3 or more | -1.5 / -3.0 |
| `BALANCED_DAMAGE` | physical and magic share both within 0.3..0.7 | +1.0 |
| `STRONG_ENGAGE` | at least 2 heroes tagged `ENGAGE` and `frontlineScore >= 3` | +1.0 |
- `structural` = sum of flag edges, clamped to **[-6, +2]**.
- `OFF_ROLE_PICKS` is in addition to the existing -3.5 proficiency penalty for off-role picks in `evaluateHeroDraft()`; do not remove that penalty.

### 3.3 Plan alignment (tactical alignment)
The user's plan is `STATE.plan`; the opponent's plan is `m.enemyPlan` (both are `GamePlan`; see `GAMEPLAN_OPTS` in `src/data/tactics.ts`). For each phase, the chosen option id is scored against the comp:

| Phase | Option id | Metric (higher = better fit) |
|---|---|---|
| early | `INVADE` | count of `BURST` or `MOBILE` heroes |
| early | `GANK` | count of `MOBILE` heroes + `ccTotal / 4` |
| early | `FREEZE` | mean `waveClear` + count of heroes with `SCALE` archetype |
| early | `PLATES` | mean of the top-2 `pushPower` |
| mid | `GROUP` | `ccTotal / 2` + `frontlineScore` |
| mid | `PICK` | count of `BURST` + count of `MOBILE` heroes |
| mid | `SPLIT` | mean of the top-2 `pushPower` |
| mid | `TEMPO` | count of `MOBILE` heroes + mean `waveClear` |
| late | `FRONT` | `frontlineScore` + `ccTotal / 3` |
| late | `PICK` | count of `BURST` heroes |
| late | `SPLIT` | mean of the top-2 `pushPower` |
| late | `HIGHGROUND` | mean of the top-2 `waveClear` + `frontlineScore / 2` |

- Fit per phase = `clamp((metric - neutral) / spread, -1, 1) * 1.5`, giving **-1.5 .. +1.5** per phase. `neutral` and `spread` per option are constants in `DRAFT_BALANCE`, set so that a random valid comp averages about 0 and fewer than 30% of random comps saturate at either end (verified in §9).
- `planFit.total` = sum of the three phases, clamped to **[-3, +3]**.
- This is separate from the existing plan rock-paper-scissors (`evalPhaseMatchup`) and the Familiarity bonus; do not remove either.

## 4. Integration Into the Existing Draft Evaluation
In `evaluateHeroDraft()` (keep all existing terms and their order):
```
existing  = clamp(rawDiff * 0.32, -6.5, 6.5)                 // unchanged
compDiff  = (compU.structural - compO.structural) + (compU.planFit.total - compO.planFit.total)
advantage = clamp(existing + compDiff, -9, +9)
```
- Compute `compU` for `draft.userPicks` with `STATE.plan` and `compO` for `draft.oppPicks` with `m.enemyPlan`.
- Extend `HeroDraftEvaluation` with **optional** fields so old saved matches still load: `composition?: { user: CompositionReport; opp: CompositionReport }` and `breakdown?: { meta; proficiency; counter; synergy; structural; planFit }` (each as signed edge points).
- If `evaluation.composition` is missing (e.g. an old save), recompute it on demand; never throw.
- If persistence has a version or migration mechanism, bump and migrate; otherwise rely on the optional fields.

### 4.1 Typed hints and alerts (also fixes engine strings with emoji)
New engine code must not produce display strings. Replace the string arrays with typed data, and render text in the UI via `draftText.ts`:
```ts
export type DraftBadge =
  | { kind: 'SIG'; playerName: string }
  | { kind: 'COUNTER'; heroId: string }          // this pick counters heroId
  | { kind: 'SYNERGY'; heroId: string }
  | { kind: 'TARGET_BAN' }
  | { kind: 'FILLS_NEED'; need: 'FRONTLINE' | 'MAGIC' | 'PHYSICAL' | 'CC' };
```
- `HeroDraftHint.badges` becomes `DraftBadge[]` (max 2 shown, FILLS_NEED has priority when the user's comp has an active need).
- `counterAlerts` and `synergyNotes` become typed entries (kind + hero ids), not formatted text.
- This is an engine-to-UI contract change: update `draftView.ts` (and any other consumer found by `tsc`) in the same phase so the build stays green.

## 5. Phase Power Curve in the Live Sim
In `calcLiveEdge()` (`src/engine/liveMatch.ts`), after the existing draft term and only when the draft is complete:
```
curveEdge = clamp((uCurve[phase] - oCurve[phase]) / 12, -3, 3)
edge += curveEdge
```
- `uCurve` / `oCurve` are the compositions' mean curves (§3.1) for the current `phase`.
- Surface it in the live trigger log only when it crosses +-1.0 (e.g. "late game favors us"), as a typed or bilingual line without emoji.
- Do not touch other edge terms, objective formulas, or the fight probabilities.

## 6. AI Draft Behavior (`aiPickOrBanHero`)
- `scoreHeroForPick`: add a composition-need bonus using the AI side's current picks. Fill a missing frontline, missing magic or physical damage, or low CC first (bonus on the order of +2.5 for the most urgent need, +1.2 for a secondary need). Penalize picks that would complete a flagged comp (e.g. a fifth physical hero with no magic).
- `scoreHeroForBan`: add a small bonus (about +1.5) for banning the hero that would best fill the **enemy's** urgent need.
- Keep the existing jitter so the AI is not perfectly predictable.
- `delegateDraftToCoach()` uses the same scoring, so delegating can never produce a flagged troll comp unless no legal hero can fix it.
- Both sides use identical rules. Never give the AI an invisible advantage.

## 7. Draft UI Requirements (restyle per Rule 04; this section only defines the information)
The player must be able to see why a draft is good or bad before locking picks.
- **Composition panel** (always visible during the draft): damage split bar (physical / magic / true), frontline meter, CC total, and a three-bar early / mid / late power curve with the enemy's picks-so-far overlaid.
- **Flags list:** each active flag with severity (critical = edge <= -2, warning = other negative, positive = bonus), a one-line bilingual reason, and its edge value, e.g. "-3.0". No emoji; use `icon()`.
- **Pick hints:** typed badges (§4.1), and the hero grid highlights heroes that fix an active need.
- **Plan alignment strip:** for each phase, the selected option and whether the comp supports it (fit as a small bar).
- **Post-draft breakdown:** table of `breakdown` (meta, proficiency, counter, synergy, composition, plan fit, total) so the player learns what happened.
- Locked or unavailable information shows a reason, not a blank (Rule 04 §6).

## 8. Team Dossier (`src/engine/teamDossier.ts`)
A club-page style summary for any team, used by the Dashboard "Next Opponent" tile, the pre-match screen, and a drawer opened by clicking a team name in standings.
```ts
export interface TeamDossier {
  teamId: string;
  roster: { name: string; role: Role; ovr: number; age?: number; isImport: boolean }[]; // always visible
  record: string; form: ('W' | 'L')[];                                                  // always visible
  stance?: TacticalStyle;                    // scout >= 40
  weakLane?: Role;                           // scout >= 40
  signatureHeroes?: { player: string; heroIds: string[] }[];   // scout >= 40
  likelyBans?: string[];                     // scout >= 40 (top 3 hero ids, derived from the user's best signature heroes and the opponent's priorities)
  gameplan?: GamePlan;                       // scout >= 70
  draftTendency?: { archetype: HeroArchetype; expectedFlags: CompFlag[] };  // scout >= 70
  locked: { field: string; needScout: number }[];   // what is hidden and the level required
}
export function buildTeamDossier(teamId: string, scoutLevel: number): TeamDossier;
```
- Pure and deterministic: derived from roster, signature heroes (`getOppDraftPlayers`-style data), stance, and a seeded hash of `teamId + season`. It must not mutate `STATE` and must return the same result if called twice.
- Fog of war: fields above the current scout level are **omitted and listed in `locked`**. The UI shows "Needs scouting X%" for each, never a fake value.
- Own club: all fields visible (scout level is irrelevant).
- Out of scope for now: persistent per-team draft history.

## 9. Balance Verification (a hard gate, not a suggestion)

### 9.1 Harness: `scripts/sim-balance.ts` + `npm run sim:balance`
- Use `tsx` (add as a devDependency). First check whether `liveMatch.ts` can run headless (no DOM, bootstrapped `STATE`). Prefer running **real series** through the existing engine with fixed seeds. If that needs more than a minimal bootstrap, build the smallest `simHarness.ts` possible. If a full series cannot run headless without refactoring the engine, fall back to a fight-level Monte Carlo that uses the same `winProb` formula, and state this limitation in the report.
- Seeded and reproducible; N >= 1000 series per scenario (Bo3).

### 9.2 Acceptance targets (initial; tune ONLY the constants in `draftBalance.ts`)
| # | Scenario | Target |
|---|---|---|
| A | Equal OVR, both competent AI drafts | favorite win rate 45-55% |
| B | +10 OVR favorite, both competent | favorite wins 80-92% |
| C | -10 OVR underdog with a strong counter-draft and plan-aligned comp vs an average draft | underdog wins 30-45% |
| D | +10 OVR favorite with a troll draft (no frontline, one-dimensional damage, 3 off-role picks) vs a competent underdog | favorite wins <= 50% and at least 25 percentage points below scenario B |
| E | Both sides use the same troll draft | 45-55% |
| F | Competent AI drafts | fewer than 10% trigger `NO_FRONTLINE` or `ONE_DIMENSIONAL_DAMAGE` |
| G | Random user draft vs AI | mean absolute `draftAdvantage` between 1.5 and 3.5, 95th percentile <= 9 |
| H | Plan fit over random valid comps | per-phase mean within +-0.3, fewer than 30% saturated |
- If a target cannot be met by tuning constants alone, **report it with the measured numbers**; do not add special-case code to force the result.

### 9.3 Reports
- `npm run validate:heroes` prints the coverage table; also generate `docs/HERO_TACTICAL_REVIEW.md` (every hero with damage type, frontline, CC, wave clear, push power, curve, tags, and a "needs human review" mark for uncertain entries) so the owner can audit the data.

## 10. Compatibility, Safety, Definition of Done
- Engine files stay free of HTML, CSS, and emoji. New user-facing text is bilingual (`L(id, en)`) and lives in `src/data/draftText.ts`.
- Do not change `HeroDef`, hero ids, the meaning of `counters` / `synergizesWith`, or the import quota logic.
- Old saves and mid-match states must load without errors (optional fields, defensive recompute).
- Done when: `npm run build` passes, `npm run validate:heroes` passes, `npm run sim:balance` meets (or honestly reports against) every §9.2 target, the draft screen shows the §7 information in both languages, a complete career playthrough (draft, 2 games, series end) has zero console errors, and no unrelated engine behavior changed.
