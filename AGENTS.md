# AGENTS.md — MPL ID Dynasty Manager (Football Manager–style, Mobile Legends Esports)

## 1. Project Identity
- **Title:** MPL ID Dynasty Manager (Season 18+ career simulator).
- **Genre:** Deep management & tactical simulation. Football Manager structure applied to MLBB esports (MPL Indonesia).
- **Start point:** MPL Indonesia Season 18 (2026), using **real active rosters**.
- **Forbidden in Career Mode:** gacha, spinning wheel, random roster drafting, and retired players as active career players.
  - Legacy S1–S17 data may exist **only** in the read-only historical Database / Hall of Fame views, never in the career player pool.
- **Classic Wheel Draft mode is deprecated.** Do not extend it. It is removed in UI Phase U0.

## 2. Tech Stack (source of truth: this section, not older docs)
- **Vite 6 + TypeScript 5 (strict)**, plain DOM rendering with template strings. No React/Vue/Tailwind.
- Scripts: `npm run dev`, `npm run typecheck`, `npm run build` (runs `tsc --noEmit` then `vite build`).
- **Every change must keep `npm run build` passing with zero TypeScript errors.**
- Offline-first: save slots + Export/Import `.json` (see `src/core/persistence.ts`). No backend calls.
- Fonts and assets must be bundled locally (e.g. `@fontsource-variable/inter`), never loaded from a CDN.
- Bilingual UI: Bahasa Indonesia (default) and English via `src/core/i18n.ts` (`L(id, en)` helper). Never hardcode a user-facing string in one language only.

## 3. Directory Structure (actual)
```text
index.html
src/
├── main.ts               # bootstrap, global action bindings (legacy), render()
├── core/                 # i18n.ts, persistence.ts, rng.ts, state.ts (STATE), storage.ts
├── data/                 # activeDatabase, clubs, heroes, rosters, tactics
├── engine/               # game logic ONLY: ovr, calendar, draft/heroDraft, liveMatch, season,
│                         # transferEngine, financeEngine, boardEngine, lockerRoom, mdlLeague, evolution, team
├── styles/               # main.css (to be split: tokens.css, base.css, layout.css, components.css)
├── types/index.ts
└── ui/
    ├── render.ts         # screen router (STATE.screen) -> view functions
    ├── sidebar.ts        # FM shell (sidebar + main)
    ├── seasonHub.ts      # hub tabs (STATE.hubTab)
    ├── *View.ts / setupDraft.ts / postseason.ts / modals.ts
    └── components/       # radarChart.ts, minimap2d.ts (+ new shared UI components)
```

## 4. Separation of Concerns (strict)
- `src/engine/**` and `src/data/**` contain **no HTML and no CSS**.
- `src/ui/**` contains **no game rules** (no OVR math, no transfer logic). It reads `STATE` and calls engine functions.
- **UI-only tasks must not edit `src/engine/**` or `src/data/**`.** If a UI task seems to need an engine change, stop and report instead of editing.
- Do not rename or change the signature of engine functions during UI work.

## 4b. Game Rules That Must Never Break (details in `.agents/rules/01–03`)
- Players use 6 attributes (`mechanics, macro, teamfight, heroPool, clutch, consistency`) with the role-weighted OVR formula.
- **Import quota:** max 2 non-ID players in the starting 5, max 3 on the roster. Enforced in squad selection and transfers.
- Transfers (inter-club, loans) are **off-season only**; MDL academy promotion is allowed in-season (max 2/season).
- Real MPL ID S18 clubs: BTR, NAVI, TLID, AE, ONIC, EVOS, DEWA, RRQ, GEEK.

## 5. UI/UX Direction
- Visual language: dark, matte, data-dense management dashboard inspired by Football Manager's structure (persistent sidebar, top bar with Continue, tile grid, sortable tables, radar chart).
- The binding spec is `.agents/rules/04-ui-ux-design-system.md`. **Read it before touching any UI file.**
- Do not copy Football Manager (or Moonton/MLBB) logos, icons, fonts, or proprietary assets. Capture the design language only.

## 6. Working Agreement for Agents
1. Read this file and the rule files relevant to the task before editing.
2. Work in small, verifiable steps. One phase per session (`UI_PHASE_PROMPTS.md`).
3. After each phase: `npm run build`, run `npm run ui:audit` (once it exists), open the app in the browser, check desktop (1440×900) and mobile (390×844), and confirm **zero console errors**.
4. Report: files changed, what was verified, anything left undone. Do not claim something works without running it.

## 7. Manager Character, Coaching Carousel & Player Chat (added Dec 2026)
- **Manager creation** (`src/ui/setupDraft.ts`): 2-step setup — create a manager (name, IGN, age, nationality, background, coaching philosophy = perk, attribute points), then pick a club. `STATE.managerProfile` holds it; `STATE.coach` is the user's own Coach (`id: 'USER'`) built by `buildUserCoach()`.
- **Real S18 head coaches** (`src/data/rosters.ts` COACHES, `clubs.ts` coachId): K Dot (BTR), YnoT (NAVI), Honjaw (TLID), Xepher (AE), CW (ONIC), Aldo (EVOS), Right (DEWA), Adi (RRQ), Erpang (GEEK). Other well-known coaches start as free agents.
- **Domino engine** (`src/engine/coachCarousel.ts`): `STATE.coachCarousel.assignments` maps club → coach. `appointUserToClub()` displaces the club's coach, who may fill a vacancy, poach another club's seat (chain continues) or become a free agent. `runEndOfSeasonCoachSackings()` runs in `finalizeSeason`. Always use `getClubHeadCoach(orgId)` instead of `club.coachId`.
- **Where head coaches come from**: one pool for everybody. An MPL club picks from free coaches, coaches of MDL clubs (`FROM_MDL`), its own assistant or analyst (`PROMOTED_ASSISTANT`) and those of other clubs or without a job (`STEPPED_UP`). MDL clubs have head coaches too (`coachCarousel.mdl`); they add up to one point of power, help the growth of their players, gain reputation with a good season and may be sacked after a bad one. The manager's own staff only leave through a bid he answers (section 16). One person has one job: head coach, staff or player (`headCoachIds`, `worksAsStaff`, `leaveStaffJob`). Check: `npx tsx scripts/coach-check.mts` must print PASS.
- **Player chat** (`src/engine/playerChat.ts`, text in `src/data/chatLines.ts`, UI `src/ui/playerChatView.ts`): hidden `Player.personality` (8 traits, deterministic per IGN) + `rapport`. Topic × tone × personality × form × manager attributes → POSITIVE/NEUTRAL/NEGATIVE reply with morale/sharpness/chemistry/rapport effects. One chat per player per day.

## 8. AI Club Balance Layer (added Dec 2026)
- AI clubs no longer use a frozen `avg OVR + 1.2` power. `src/engine/aiClubs.ts` keeps per-club dynamics in `STATE.aiClubs` (chemistry, morale, sharpness, trainBonus), runs the same BALANCED training template a default user gets, and applies the same post-match morale/sharpness/chemistry effects.
- User and AI power share one formula (`team.ts`: `moraleSharpnessMod`, `chemistryPower`, `styleBonusFor`). AI head-coach perks (PLAYOFF, GAME3, stance boosts, LANE_FOCUS, STREAK, FLEX, MONEYBALL, CHEM) apply to AI sides in quick sim and live matches (`getAiSideMods`), and AI coaches pick the stance that best fits their roster + perk.
- Chemistry gains have diminishing returns near 100 (`applyChemDelta`, shared). International seeds are shifted by the MPL AI readiness offset.
- Check balance after any change to power/morale/chemistry/training: `npx tsx scripts/balance-sim.mts` (target: a passive user ranks within ~1 place of the same club under AI control).

## 9. Individual Attributes in Matches (added Dec 2026)
- `src/engine/playerPerformance.ts` is the single place where the 6 attributes act inside a match (live engine and quick sim):
  - `consistency` → per-game form swing (`formSd`), rolled per game for every starter of both teams.
  - Phase shape (`PHASE_BLEND`): early = mechanics/heroPool, mid = macro/teamfight, late = teamfight/clutch; edge is relative to the squad's own avg OVR.
  - `clutch` → deciding games and late game; JGL/MID/ROAM `macro` (+ late clutch) → Turtle/Lord contests.
  - Kills by role × mechanics × form; deaths weighted by low mechanics/consistency.
  - Quick sim now writes per-player game ratings into `formHistory`/`seasonRatings` (feeds development) and picks the MVP from ratings.
- Check after tuning: `npx tsx scripts/attribute-check.mts` and `npx tsx scripts/balance-sim.mts`.

## 10. Live Match Calibration (added Dec 2026)
- All amplifier constants of the live engine live in `LIVE_CAL` (`src/engine/liveMatch.ts`). Do not hardcode new multipliers elsewhere.
- Draft impact saturates: `draftImpact(adv) = draftCap × tanh(adv / draftScale)` (≈ ±7 max) instead of `adv × 0.88` (up to ±22). Draft still decides close games (Rule 05) but no longer locks them.
- Broken drafts are punished beyond that cap (`brokenDraftEdge`): every structural-penalty point below −10 (out-of-role heroes, no frontline, unplayable picks) costs 1.5 edge, both ways. Rational coach/AI drafts stay above ≈ −17, random drafts sit around −20 to −30. Check with `npx tsx scripts/troll-draft-check.mts` (TLID vs DEWA: coach draft ≈ 90%, random draft grade C ≈ 40%, D ≈ 5%, F ≈ 0%).
- Per-phase hidden game flow (`live.flow`, SD `LIVE_CAL.flowSd`) keeps ~40 fights per game from all leaning the same way; strong swings are announced in live commentary.
- Gold↔edge feedback is capped (`goldEdgeCap`, `incomeEdge*`) and a team behind in gold earns bounty gold when it wins a fight.
- Target after any engine change (`npx tsx scripts/live-calibration.mts`): live win% within ~12 pts RMSE of quick sim for the same pair (deviations should follow draft advantage), and 15–30% comebacks from −2k gold at 8:00 in even matchups.

## 11. Unpredictability (added Dec 2026)
- Every simulated game (quick sim, Pre-Season Cup, MDL) uses `gameWinProb(diff)` with `GAME_WIN_TEMP = 7.5` (`src/engine/team.ts`), not a local logistic. A 16-point favourite still drops ~1 game in 10; a 9-point favourite ~1 in 4.
- The live engine is calibrated against that curve (`LIVE_CAL` in `liveMatch.ts`: flowSd 14, fightTemp 10, pitTemp 7.5, draftCap 6, goldEdgeCap 2.5). Tactics, attributes and draft still move results (e.g. stance counter vs countered ≈ ±15 pts in an even match) but no longer lock them.
- If you change `GAME_WIN_TEMP`, re-run `scripts/live-calibration.mts` and retune `LIVE_CAL` so live stays within ~12 pts RMSE of quick sim.

## 12. Morale & Sharpness Dynamics (added Dec 2026)
- Never write `p.morale = clamp(...)` / `p.sharpness = clamp(...)` directly: use `addMorale` / `addSharpness` from `src/engine/team.ts` (gains shrink near 100, losses apply in full). AI clubs (`aiClubs.ts`) use the same helpers.
- Daily drift toward baseline (`driftMorale` → 62, `driftSharpness` → 55) runs once per calendar day in `overnightRecovery()` (user) and the AI daily tick.
- Training moves morale at `TRAINING_MORALE_SCALE` (0.5); series results move it by `MORALE_WIN` (+6) / `MORALE_LOSS` (−8).
- Expected season ranges: BALANCED ≈ morale 70 / sharpness 75–80; HARDCORE ≈ 56–65 / 85; RECOVERY ≈ 73–80 / 50–66; teams losing most series ≈ 64 morale, winning most ≈ 78.

## 13. Living AI World (added Dec 2026)
- `src/engine/aiWorld.ts` owns AI club management beyond power dynamics:
  - `ensureAiSquads()` (run in `launchSeason`): every AI club fields all 5 roles and (from S19) ≥ 6 players, max 9; academy first, then free agents / independent MDL. S18 real rosters are only patched if a role is missing.
  - `aiWeeklyManagement()` (weekly, from the AI daily tick): bench starters whose last-5 form < 6.4 when a comparable sub exists (`Player.aiBenched`, honoured by `getClubRosterFromWorld`), otherwise call up academy talent; promote academy players who outgrow the starter. Max 2 call-ups per season (same rule as the user).
  - `aiAfterSeries()`: after 3 straight series losses the head coach switches stance. `aiMatchStance()`: before facing the user, AI coaches may counter the user's most-used league stance (`STATE.userStanceLog`), more likely with higher coach reputation and a predictable user.
  - `runAiInterClubMoves()` (each off-season day): AI clubs buy +3 OVR upgrades from other AI clubs; players only move to an equally appealing club (`clubAppeal` = prestige + last finish), sellers part more easily with cover.
- AI players train with the same development model as the user (`developSquadSession` in `development.ts`) and log game ratings/appearances (`recordAiPlayerGame`), so development uses real playing time for every MPL club.
- Contract renewals: AI keeps prime starters (85%), but ambitious starters at bottom-half clubs often leave.
- Check with `npx tsx scripts/world-dynamics.mts`: expect ~1–1.5 starters changed per AI club per off-season and season-to-season rank correlation ~0.5–0.7.

## 14. Player Development (added Dec 2026)
- `src/engine/development.ts` is the only place attributes grow (ageing decline stays in `evolution.ts`). Never call `applyAttrGrowth` from training code.
- Yearly budget (OVR) = age base (16–18: 4.0 · 19–20: 3.0 · 21–22: 1.8 · 23–24: 0.9 · 25–26: 0.3 · 27+: 0) × gap to potential (gap/8, max 1.25) × professionalism (hidden 1–20 from personality, ×0.73–1.30) × environment (facilities, user "Pembinaan Muda" / AI coach rep, senior professional mentor) × playing time × form.
- 60% is spent through in-season training (`developSquadSession`, per session: `SESSION_INTENSITY` decides how much, `SESSION_DIRECTION` + individual focus decide which attributes); 40% in the off-season (`offSeasonDevelopment`). Non-MPL players get their full budget in the off-season. Growth never exceeds potential.
- Individual focus options: MECH, MACRO, TEAMFIGHT, OBJ, MENTAL (direction) and RECOVERY (−15% growth, more stamina).
- The coaching staff posts a development report to the inbox on days 27, 55 and 69 (category SCOUT), with hints instead of hidden numbers.
- Check with `npx tsx scripts/development-audit.mts`: young players grow fastest, nobody exceeds potential, MPL average OVR stays ~85–87 after 4 seasons.

## 15. Scouting & Fog of War (added Dec 2026)
- `src/engine/scouting.ts`: every non-owned player has a knowledge level 0–100 (`STATE.scoutKnowledge`). Own first team and own academy are always 100. Start values come from fame (MPL ~45–80, imports 20–60, LFT 35, MDL 15, newgens 5).
- Knowledge grows by watching the league (MPL, daily), playing against a club (+12 for its starters), scouts, each off-season transfer day (= 7 scouting days), and wonderkid alerts (+25). Scouting never takes a player of another club above 94%.
- **Assignments** (`STATE.scoutAssignments`, one per scout plus one for the manager, whose eye is untrained): watch one player (about 9 days for the best scout, 15 for a poor one, then a letter), or a search with a `ScoutBrief` (place, lane, age, ready or future, 14 to 60 days) that ends with a letter of up to four names. "Menilai pemain" sets speed and accuracy of reports, "Mencari bakat" whom a search turns up and how well potential is judged.
- **Reports** (`STATE.scoutReports`): the best opinion on a player with the skills of its writer. They decide how narrow the range gets and how far off it may be: with a poor scout the truth lies outside in about a quarter of the reports, with a very good one never. What the league shows (`base`) stays when it is more exact than the report. A better scout can look again; a poorer one never replaces a good report; reports age by season. The grade A to E (`scoutVerdict`) compares estimates with our starter.
- **Shortlist** (`STATE.shortlist`): a letter when somebody is listed, free, moves or enters his last contract season; with `STATE.scoutAuto` free scouts watch it by themselves (never the manager).
- Page: `ui/scoutingView.ts`, one screen on computers. Sort before cutting a list.
- UI must never show hidden truth for non-owned players: use `scoutView` / `scoutOvrCell` / `scoutPaCell` / `scoutRangeValue` (`ui/components/scoutDisplay.ts`), `estOvr` / `estPa` for sorting & filters, `looksLikeWonderkid` for WK tags and `visibleTrait` for trait text. Personality, ambition/loyalty and training attitude show from 60% knowledge; condition (stamina, sharpness, morale) and Eff OVR only for own players.
- Without a report the range always contains the true value (width shrinks with knowledge); the centre is biased per player so estimates can mislead. AI clubs see everything.
- Check with `npx tsx scripts/scouting-check.mts` and `npx tsx scripts/scout-report-check.mts`.

## 16. Staff & Facilities (added Dec 2026)
- `src/engine/staff.ts` + `src/ui/staffView.ts` (hub tab `STAFF`, sidebar "Staf & Fasilitas"). State: `STATE.clubStaff` for the user's current club (rebuilt when the user changes club).
- **People**: `data/staff/staffDatabase.ts`. Assistants, analysts and coaches are 296 real people (`realStaff.ts`: MPL, MDL, PH, MY and other leagues); scouts, physios and psychologists are invented (40 each), because no public source lists them. For a real person show only what a source says: real name, country, career. Never invent an age, a background or a private detail; an unknown value stays empty. Women's teams are left out. The known season 18 staff start in their real chairs (`REAL_S18_STAFF`). Their level is our estimate from league, years and titles (`realLevel`); little information gives a low to middle level.
- **Attributes** (`data/staff/attributes.ts`): the same 16 for everybody, 1 to 20, in four groups. `POST_WEIGHTS` says what a post needs, `postRating` gives the rating in that post, so an analyst may be the better head coach. `KEY_ATTRS` are the two with a direct effect per post.
- **Two skills per post, both with an effect**: ASSISTANT (growth of players 21+ / up to 20), ANALYST (match prep / scouting speed), SCOUT ×2 (watching one player / finding talent), PHYSIO (nightly stamina / burnout risk), PSYCH (morale baseline / morale of players below 60). Ability is the rating in the post (`postRating`); wage `1.5 + 0.06·ability²` Jt per month. Empty post = 6. Of two scouts the better one counts, so a second scout never does harm.
- **Market**: six people per post (eight in the transfer window), each leaves after 10 to 38 days and somebody else comes (`staffDailyTick`). At least half of a post can be persuaded; the limit is `staffAbilityCap()` (club prestige + manager reputation).
- **Adverts** (`placeAdvert`): 5 Jt, open 10 days, one per post. Three to five applicants, all willing, arrive with an inbox letter and wait 21 days.
- **Talks** (`offerStaff`): wage and length (1 to 3 seasons) against `askingWageJt`. Everybody has a wish (`staffWish`): wage, a long contract or a short one. Up to `PERSUADE_REACH` (3) above the pull of the club somebody is in doubt and asks 15% more per point; further above he declines at any wage. An offer below his hidden floor costs patience and brings the demand down; after three (or one insult and another) he stops talking for ten days. Accepting the demand always works at once: talks save money, they never stand in the way.
- **Other clubs** (`clubStaff.league`): every MPL club has its own staff with contracts, one post held by somebody near the best the club can attract. They can be hired away: the club wants twice his severance (`buyoutJt`), nothing once the contract is over, and lets at most `POACH_LIMIT` (2) go to us per season. Leaving a job costs at least one point of our pull, more if his club stands higher (`staffGap`). The club fills the empty post after some days, also from the market (`rivalsHire`). Its assistant coach counts for the growth of its players by the same rule as ours (`rivalCoachingShare`); the other posts have no effect for AI clubs, so never claim one. Whoever changes clubs as a manager leaves his staff behind and takes over the staff there. Nobody may have two jobs.
- **Years** (`engine/staffCareer.ts`, state `STATE.staffCareer`): once a season, in `runOffSeasonEvolution`, the young gain attribute points where they work (half the pace without a job, up to a hidden talent), nobody ever gets worse (owner's rule), and the old may stop: invented people from 53, real people from 14 years in the trade because their age is unknown. Whoever has a job announces it a season before (`leaving`); then he is not hired as head coach, wanted by others or renewed. Retired players and invented graduates take their places. Read people through `staffInfo` / `staffPool` of this file, never from the database directly: it does not know growth, retirement or newcomers. Check: `npx tsx scripts/staff-career-check.mts`.
- **Market list** (`ui/staffView.ts`): two sources ("Tanpa klub", "Staf klub lain"), then the post. "Tanpa klub" is everybody unattached: the 6 to 8 per post who look for work (`candidates`) and all others (`idleStaff`, 15% dearer, stored only once talks begin). `columns()` defines head and cells together and every column can be sorted (`sortValue`); with one post chosen its two skills become columns. Every number on a filter comes from `matches()`, the same function that fills the list. Phones sort through a select. A post is offered to people whose main work it is (`free`); head coaches stay on the coach market.
- **Analyst's report** (`engine/oppReport.ts`, stages and work in `engine/oppScout.ts`, section 38): what he expects of an opponent's plan, how sure he is and whom to press. "Membaca lawan" decides how often he is right, together with the stage of the report, the days he put into it, the video work and the lab; when he misses a coach leaving his usual way, he expects the usual way. "Mengolah data" decides how many phases he covers and how much a second opponent suffers. He may be wrong, so the UI says "mungkin" and never presents a guess as a fact; the true plan is never shown before the first game. AI plans leave the textbook of their style in about a quarter of the phases (`planFor`), otherwise there would be nothing to read. Without an analyst the manager reads the recordings himself from 40% video work on (`OWN_READ_LEVEL`). `judgeReport` holds his reads against the real plan, in live and simulated matches.
- **Weekly staff meeting** (`engine/staffNotes.ts`, Monday evening, one letter): at most one proposal each from the assistant (a player of our MDL team, seen through a blur that shrinks with "Membina muda"), the physio (rest or full training) and the psychologist (whom to talk to and how; a talk held as advised gets `preparedBonus`). Buttons carry it out. It never holds "Lanjut". Cards of both: `ui/staffNotesView.ts`. Check: `npx tsx scripts/staff-advice-check.mts`.
- **Bids for our staff** (`engine/staffBids.ts`, card in `ui/staffBidView.ts`): a club that would gain at least two points wants somebody for the same post; in the window MDL and MPL clubs also offer an assistant or analyst the chair of head coach. At most two bids per season, never twice for one person, never for somebody signed this season. The manager raises the wage (`stayWageJt`), holds him (skills −2 for 45 days, new contract 20% dearer, gone at its end without one) or lets him go for the compensation we would pay ourselves (`buyoutFor`). Four days to answer; the last one holds "Lanjut" (task `STAFF`). Silence holds him; with his contract over he leaves. Every consequence is written on the choice. Check: `npx tsx scripts/staff-bid-check.mts`.
- **Contracts**: signing costs one month's wage, releasing three months in the last season and two more per further season. `offerStaff(id, offer, replaceId)` replaces in one step; never make the manager empty a post first. Contracts are renewed from their last season until the window closes. Those nobody dealt with run on for one season at the wage asked for; only staff above the pull of the club leave (`settleContracts`), and a letter tells it.
- **UI**: posts and buildings on the first tab, market with one profile at its side on the second. No page scroll from 1180x640.
- Facilities TRAINING / RECOVERY / ANALYTICS (Lv 1–5, start from club lore): upgrade costs `250 × level` Jt from the transfer budget, takes 21 days, upkeep 15 Jt/level/season.
- **Check**: `npx tsx scripts/staff-check.mts` must print PASS.
- All effects are centred on ability 10 / Lv 3 (neutral); season costs replace the old flat staff + gaming-house upkeep in `settleEndOfSeasonFinances`.

## 17. Player & Opposition Instructions (added Dec 2026)
- `src/engine/playerInstructions.ts` + `src/ui/instructionsView.ts` (tile in the Tactics tab). State: `STATE.playerInstructions` (per lane: 'AUTO' or an instruction id) and `STATE.oppTarget` (lane of the opponent to press).
- Three instructions per lane (EXP Split/Frontline/Peel, JGL Farm/Gank/Invade, MID Roam/Control/Burst, GOLD Safe/Aggro/Siege, ROAM Engage/Vision/Bodyguard). Each has a roughly zero-sum phase vector, an attribute fit (scales the phase effect and adds `fit × 0.1`), stance coherence (+0.2), a lane-duel counter (±0.8) and kill/death multipliers.
- 'AUTO' (and every AI club) picks the best fit for the stance, so a passive user plays at parity. In live matches an AI coach that lost the previous game may switch ~40% of lanes to counter the user's instructions.
- Opponent instructions are shown in the UI only when `STATE.scout + staffMatchPrepBonus() ≥ 15`; the pressing target's star marker uses scout estimates, never true ratings.
- Applied in quick sim (`simulateSeries`, phase-averaged) and live (`live.instrEdge`, per phase, ×0.72). Check with `npx tsx scripts/instructions-check.mts` (expected in an even match: countered in every lane ≈ −10 pts, perfect read ≈ +3–5 pts, misfit ≈ −4 pts).

## 18. Post-Match Analysis (added Dec 2026)
- `src/engine/matchAnalysis.ts` + part "Tim kita" of the Data Hub (section 38); `src/ui/analysisView.ts` has the factor lists of match reports. Every user game (live and quick sim) is logged in `STATE.matchLog` with a factor breakdown in live-edge points from the user's perspective: SQUAD, TACTICS, COACH, DRAFT (live only), INSTRUCTIONS, FORM, FLOW.
- Quick sim factors are scaled ×0.72 to match the live engine; quick-sim FLOW = (result − expected win probability) × 8, live FLOW = average hidden game flow. FLOW is never ranked as the "main cause" in advice (it is a residual).
- Reports: quick-sim match modal shows the top two factors per game; the live intermission breakdown adds the full factor model. The analysis tab shows wins-vs-losses factor averages, phase & objective control (live), player form (avg, last 5, trend), recent games and rule-based assistant advice (`buildInsights`).
- When adding a new match system, add its contribution to the factor breakdown in both `simulateSeries` and `finishLiveGame`.
- Check with `npx tsx scripts/analysis-check.mts`.

## 19. Narrative & Media (added Dec 2026)
- `src/engine/media.ts` + `src/ui/mediaView.ts` (hub tab `MEDIA`, sidebar "Media & Fans", inbox category `MEDIA`). State: `STATE.media` (fanMood, mediaRel, press, headlines, mindGames, told).
- After every user series (regular, playoff, international) `onUserSeriesResult` updates fan mood (derbies ×2, upsets, knockouts ×1.5), nudges the board (±1 only when fans ≥70 or ≤30), writes headlines and opens a post-match press conference. The day before a derby (`getDerbyInfo`) a pre-match conference opens.
- Press answers have real effects: squad morale (scaled by manager motivation), a named player's morale & rapport (personality changes how criticism lands), fans, media relations, board, or mind games — success chance from man-management/motivation and media relations; success lowers the next opponent's AI morale (−8), failure fires them up (+5). Unanswered conferences expire after 3 days (assistant attends, media −2).
- League headlines: streak milestones (5/8/12/16), streaks ending, once-per-season crisis stories; one-off stories are deduped via `media.told`.
- Season end (`settleMediaSeason` in `finalizeSeason`): fan mood → fanbase, media relations → manager reputation; both regress toward neutral.
- Check with `npx tsx scripts/media-check.mts`.

## 20. Draft Weight & Explainable Moments (revised Dec 2026, owner request)
- The owner wants the draft to decide matches and every upset to have a visible cause. Current `LIVE_CAL`: draftCap 10, draftScale 14, brokenDraftThreshold 10, brokenDraftSlope 1.5, fightTemp 14, pitTemp 9, flowSd 6 (pure-random flow kept small on purpose).
- `src/engine/liveMoments.ts` (`MOMENT_CAL`): 40% of skirmishes feature a named individual moment — OUTPLAY (weighted by mechanics+clutch and game-day form) or MISPLAY (weighted by low consistency and bad form), ±9 edge for that fight, scaled by clutch/consistency — plus Retribution steals of Turtle/Lord by the losing side's jungler (5% base, + mechanics/clutch/form). All are written to live commentary and affect that player's KDA/rating; the net effect counts toward the FORM factor in the analysis.
- Do not reintroduce unexplained random swings; add uncertainty through attribute-driven moments instead. Live results deliberately diverge from quick sim by draft quality (quick sim has no draft).

## 21. Context-Aware Text (added Dec 2026, owner request)
- `src/engine/narrative.ts` picks lines: all conditions must hold (`"won comeback lossStreak>=3"`), the most specific line that was not shown recently wins, then the least recently used. It has its own seeded stream; **never use `STATE.rng` for wording**. State: `STATE.narrative` (seen, events), saved with the career.
- Lines live in `src/data/text/press.ts` (press situations) and `src/data/text/inbox.ts` (letters per topic and sender). `src/engine/pressRoom.ts` builds the facts and questions; `sendLetter(topic, ...)` in `src/engine/inboxVoice.ts` sends inbox mail. Do not call `pushInboxMessage` directly for new messages.
- Memory: `remember(type, key)` / `recall` / `countEvents`. Current events: series, comeback, promise, needle, mind, vow, boast, blame, own, backed, soon, skipped, attended, asked, letter:*.
- **Style (owner's rules):** standard Indonesian, first person is always "aku" (never saya/gue), players and staff say "Coach", no exclamation marks, no numbers in dialogue (pass them as chips; scores are fine through `{skor}`), no stock motivational phrases. New press and inbox lines only need Indonesian; `en` is one plain fallback per situation.
- Every answer must fit **every** question variant of its situation, so avoid answers that open with "Ya"/"Tidak". Do not invent private details about real players.
- Check with `npx tsx scripts/text-check.mts` (style lint + repetition simulation; must print PASS).
- **Talks, chat and training (stage 3):** `src/data/text/chat.ts`, `talks.ts` and `training.ts` use `'conditions :: text'` strings read through `lines()`. Facts come from `chatFacts` (engine/playerChat.ts), `talkFacts` (engine/teamTalk.ts) and `trainingNote` (engine/trainingNotes.ts). Pass a `channel` to `pickText` for frequent text so it does not age the interview memory. `peekText` previews without marking a line as shown.
- Talk wording is chosen once per break (`match.talkLines`); reactions describe what the coach sees and are never quotes. A calm or firm talk about minutes with a substitute is remembered as `chatSoon`; he brings it up when he still does not play.
- Training notes must not claim results the engine does not calculate. Session effects are derived by `trainingEffects`, never typed by hand.
- **Commentary, news and fans (stage 4):** `say(team, key, en, big, { facts, slots, chips })` in `src/engine/commentary.ts` is the only way to add to the live feed; lines are in `src/data/text/live.ts`. Kill lines name the player who really scored and the one who really fell (`snapshotKills` before `creditLiveKills`, `killDetails` after). One event is one line.
- `src/data/text/news.ts` holds stories (`'conditions :: judul | isi'`) and fan voices. `publish(topic, ...)` in media.ts creates a story; set `letter: true` only for stories worth an inbox message. A press answer with a `remember` type listed in `QUOTABLE` becomes a story that quotes the coach. Fan accounts and outlets are invented; fans never insult anyone.
- **Wear (stage 5):** moments that happen several times per game also have two-sentence halves in `LIVE_PAIRS`; every second sentence must follow every first one. After a team talk only three reactions are described, the rest show numbers. Run `npx tsx scripts/text-longrun.mts` after adding text: it plays whole careers and lists worn pools and lines that never appear (`SHOW=1`).
- UI wording: play styles and plan options have Indonesian names (Agresif sejak awal, Kejar objektif, Kuat di akhir, Seimbang). Keep game terms players really use (draft, lane, turret, gold, split push).

## 22. Real-Date Calendar (added Dec 2026, owner request)
- **One calendar for everything**: `STATE.calDay` counts real days from the pre-season Monday of `STATE.seasonNum` (day 0). The transfer window and the break before pre-season have negative days. All dates come from `engine/seasonCalendar.ts`; never write `70`, `week * 7 + 4` or "6 days" again. Use `getSeasonCalendar(n)`, `leagueWeek`, `phaseOn`, `formatDate`, `fmtDay`.
- **Dates**: Season 18 is explicit (roster lock 27 Jul 2026, regular season 14 Aug to 18 Oct with a break week 21 to 27 Sep, playoffs 4 to 8 Nov, M8 grand final 23 Jan 2027; the M8 quarter and semi-final days are our simplification). Later seasons are **projections** (`official: false`): odd seasons open on the last Friday of March and lead to the MSC, even seasons open around 20 August and lead to the M-Series. When the league announces dates, add an explicit season next to `season18()`; the UI must keep saying which dates are projected.
- **Fixtures**: `data/fixtures.ts` holds the 72 real Season 18 series. `buildSchedule(teams, season)` returns `[week][matchday]`; other seasons draw the clubs into the same shape.
- **"Lanjut" is always one day** (`continueFlow.ts` to `advanceDay` or `advanceOffSeasonDay`). Matches, knockout rounds, the season report and the window start on their own dates. `skipToNextEvent()` and `skipOffSeasonTo()` are the only shortcuts and just repeat single days.
- **Playoffs and international live in the club pages** (hub tab `KNOCKOUT`, `ui/knockoutView.ts`, rules in `engine/knockout.ts`). There is no PLAYOFFS or INTL screen. `settleKnockoutRound` is the only place that writes a bracket result.
- **No dead ends**: SUMMARY and JOB_MARKET are full screens that may be left at any time. `pendingScreen()` tells the top bar which one is waiting, so its button always leads back. A new full screen must be added there. Leaving for the main menu saves first; every day autosaves.
- **Volumes stay the same on a longer calendar**: development is scaled by `developmentShare` (no growth outside the season), AI signings per window are capped (section 23) and scouts tick six times per window.
- **Old saves** are moved to the right date by `core/saveMigration.ts` (`STATE.calendarVersion`), including careers that were stuck outside the playoff bracket.
- **Check**: `npx tsx scripts/calendar-check.mts` clicks through whole careers and must print PASS after any change to the season flow.

## 23. Transfer Market (added Dec 2026, owner request)
- **No transfer screen.** The window is `STATE.offSeason` while the club pages stay open. Bids and answers arrive as inbox letters (`dealId`, `loanPlayerId`) and are answered from the letter; players are approached from Scouting or their profile; instalments are listed in Finances and on the calendar; the dashboard shows the window tile. All of it is rendered by `ui/transferView.ts`.
- **Files**: `engine/deals.ts` (the user's talks, buying and selling), `engine/dealTerms.ts` (what a package is worth, pure), `engine/payments.ts` (instalments, add-ons, sell-ons, late payment), `engine/transferEngine.ts` (opening, closing, AI clubs, news). Texts live in `data/text/inbox.ts`.
- **Talks take time**: a `TransferDeal` moves CLUB_WAIT, CLUB_REPLY, PLAYER_TERMS, PLAYER_WAIT, then DONE or FAILED. Answers take 1 to 3 days, 1 day in a short window, and come at once on deadline day. Every refusal must set `noteId`/`noteEn` with the reason.
- **Price of a package** is always `dealValueJt`: cash counts in full, instalments lose 3% a month (5% for tier 3 clubs), add-ons count by their chance. The form and the club use the same function. Limits: first payment at least 30%, four monthly instalments, add-ons up to 50% of the fee, total debt up to half of the club's cash.
- **Late payment**: 5% fine after 10 days, a registration ban for the next window after 30 (`finances.banSeason`). Payment dates use `absDay`, so they survive the change of season.
- **AI clubs stay recognisable**: `moveLimits` allows 1 to 3 signings and departures per club and window, `leagueTarget` 5 to 10 signings in total. A career starts five days before the Season 18 roster lock; in that window (`seasonReady`) AI clubs do not trade, so the real squads stay intact.
- **After loading a save** `relinkRoster` makes squad and world share the same player objects. Never skip it: a sold player would otherwise exist twice.
- **Feelings about staying** (`engine/playerFuture.ts`, `ui/futureView.ts`, texts in `data/text/future.ts` and the inbox topics). `p.unrest` (score 0 to 100, with a cause) lies on top of morale: Gelisah from 20, Kecewa from 45, Meminta pindah from 75. It comes from refused or ignored bids, being listed unasked, broken promises, and ambition after a poor season. It fades daily, pulls the resting level of morale down, and at the top sets `p.unhappy`. Quick talks (`resolvePlayerComplaint`, reassuring chat, a start in the line-up) settle bench complaints only, never a transfer request.
- **Convincing**: one talk a week per player, seven arguments, chance shown with its factors. Four of them create a `PlayerPromise` (signing, result, contract, may leave at a price), one open promise per player. Kept and broken promises are counted in `STATE.managerTrust` for the whole career and change every later talk. A contract promise gets one extension; three serious bids excuse a missed signing. Press promises (`recall('promise')`) are a different thing.
- **What he says is what he feels**: `playerMoveView` answers "do you want this move"; only WANTS is hurt by a refusal (`bidTurnedDown` uses the answer already given, `d.playerView`). Never add unrest that contradicts his answer. No letter below Gelisah.
- **Transfer list is manual** (`engine/transferList.ts`, `ui/listingView.ts`, tab "Daftar jual" in Skuad): only the manager sets `transferListed` and the price `askJt` for our players. Complaints set `unhappy` and may ask for a sale; they never list. The list is cleared when a squad is taken over. AI players keep using `transferListed` as data.
- **Sold against his will** (`playerMoveView` = STAY): `p.grudge` blocks talks with that club for two seasons. He never refuses to play; the cost is morale and chemistry.
- **Races** (`engine/biddingWar.ts`): a rival may join once per deal (`raced`), after a serious offer. We raise, buy the clause, or lose him; `rivalSigns` moves him. For our own players a second club can be asked for its best offer (`startAuction`).
- **Teammates** (`engine/squadQuestions.ts`): selling a mainstay costs squad morale and one player asks why (5 days to answer). "The money buys a new player" is a real `PlayerPromise`; a lie usually comes out.
- **Rumours** (`engine/rumours.ts`): real ones announce a move or bid that is then attempted; false ones are settled as false. Outlets differ in hidden reliability, and the game only shows their record. Announced moves and lost races count towards `leagueTarget`, so the market stays calm.
- **Deadline day** (`engine/deadlineDay.ts`): possible panic bid and bargain, then a report when the window closes. One move per player and window (`movedFor`).
- **Old players** (`engine/exPlayers.ts`): a starter with a grudge adds 1.2 team power (at most 2) against us only, in quick sim and live matches, and the analyst warns the day before. UI for all of this is `ui/dramaView.ts`.
- **Check**: `npx tsx scripts/transfer-check.mts`, `npx tsx scripts/future-check.mts` and `npx tsx scripts/drama-check.mts` must print PASS after any change here.

## 24. What Holds "Lanjut" (added Dec 2026, owner request)
- **One list**: `engine/todayTasks.ts` decides, `ui/continueFlow.ts` shows it. The button reads "Lanjut", or "Hari ini (n)" while something is due; it never gets an explanation below it. One click is still one day when the list is empty.
- **What belongs on it**: only what ends today and can be settled now (bids, replies, races, loans on deadline day, a promised contract, a teammate's question, the cup), a race on the day it starts, and rare warnings (`stop: true` on a letter: board ultimatum, unpaid instalments), the press on the day it comes, and every complaint of our players (owner requests). Rumours, news, training and tactics are marks in the inbox and must never hold the day.
- **A match does not end the day** (owner request): after our series `STATE.playedDay` marks the date, `todayUserMatch()` is null and the press waits. The next "Lanjut" (`advanceDay`) runs the evening and changes the date. Only silent runs of many days (`quickSimMatchToday(true)`, `quickSimRegular`) go straight on; there the assistant meets the press. A press conference lasts one day.
- **Complaints** (`engine/complaints.ts`): a letter sent with `complaint: kind` holds the day until the coach has dealt with it: any talk with him, `resolvePlayerComplaint`, listing him, or the matter being over (`stillTrue`). Passing costs 3 rapport; burnout of a starter costs nothing. A teammate's question holds on the day it comes and on its last day. New letters in which a player complains must set `complaint`, with his id as `key`.
- **No dead ends**: every task has a named way to let it pass, except fewer than five players, where `fillSquad()` always works. A new task needs both a title that says what ends and a `pass` choice that says what happens.
- **Every start of a day or a match asks first**: call `heldToday()` in the screen before `advanceDay`, `openTodayMatch`, quick sims and skips. The engine only has a safety net (`fillSquad` before a match; long skips stop at a task).
- **Contracts that end** (`engine/contracts.ts`, `ui/contractView.ts`): a contract covers whole seasons, the running one included. With 0 left at the start of a window the player is ours only until it closes; `releaseExpired()` then sends him to a club or to free agency for no fee. Halfway a rival may talk to him (`wantedBy`, dearer to renew). Someone who wants out does not sign before his future is settled. On deadline day each case is a task of its own and "let all pass" is not offered. `renewalAskJt` is the one place that knows his price, and screens must show that figure.
- **Assistant duties** (`engine/assistantDesk.ts`, `ui/delegationView.ts`, menu "Tugas asisten"): `STATE.delegated` lists the areas handed over. They never hold the button; `settleDelegated()` runs before every date change, decides by the modest rules stated on the settings screen and sends one `assistant_report`. The text of a rule and the rule itself must change together. Board warnings and missed payments cannot be handed over. Everything is off in a new career.
- **Check**: `npx tsx scripts/today-check.mts`, `npx tsx scripts/contract-check.mts` and `npx tsx scripts/assistant-check.mts` must print PASS. Simulation scripts that play several seasons renew with `scripts/lib/renew.mts`.

## 25. Player Profile (added Dec 2026, owner request)
- `ui/profileView.ts` draws the profile: one full screen page without tabs that pops up (`#playerDrawer`). **The owner asked for its own look, so the general UI rules (one typeface, accent only for primary buttons) do not apply here; do not "correct" it back.** A band in the colour of the player's own club (`dressProfile`) with the club device behind the name in Saira Condensed, one line of facts under it (role, age, team, squad role, contract, value), four open columns without cards, and a season strip. No development block. Colour below the band only marks what helps or hurts. Spacing comes from the `--pf-*` sizes; `fitProfile` picks the airiest of four levels (`data-fit`) that needs no scrolling. Explanations are tooltips on a computer (`section` note) and text on a phone. Say every fact once: no block may repeat another. Left and right arrow keys walk through the squad. A new block must keep the page on one screen at 1534x690, 1602x832 and 1440x900. Season by season statistics (`playerSeasons`, `STATE.statsArchive`) always come last. `engine/playerReport.ts` works out everything on it, wording is in `data/text/profile.ts`.
- **The profile only states what the engine does.** Numbers come from the functions that apply them: `ratingParts` (team.ts), `phaseShape`, `duelProfile`, `formSd` (playerPerformance.ts), `signaturePts`, `familiarPts`, `unfamiliarPts` (heroDraft.ts), `instructionFit`, `environmentParts`, `annualGrowth` (development.ts). Never copy a formula into the view. When a rule changes, change its line in `data/text/profile.ts` in the same commit.
- **Scouting still counts**: players of other clubs are read through `knownAttrs` / `scoutView`. Condition, growth and professionalism of others are never shown; personality from 60% knowledge.
- `ambition` and `loyalty` run from 4 to 10. Do not compare them with values on a 0 to 100 scale.
- **Check**: `npx tsx scripts/profile-check.mts` must print PASS.

## 26. Pressure, Durability, Settling In (added Dec 2026, owner request)
- **Pressure** (`engine/pressure.ts`): personality adds or takes points when a side is behind (a game down, or 3000 gold) and in big games (playoffs, international, deciders). Each column of `PRESSURE` must add up to zero. A LEADER among the five halves the losses of the others. Same rules in the live engine and quick sim, for both sides; it counts toward the FORM factor and `tellPressure` names the player in the commentary once per game and side.
- **Durability** (`engine/fitness.ts`): fixed 1 to 20 per player, three levels. Decides from what stamina burnout is possible, its chance and length. Always ask `burnoutChance`, never compare stamina with 25.
- **Settling in** (`engine/settling.ts`): anyone new at an MPL club starts 2.5 points down for about 6 weeks of training, imports new to Indonesia 4.5 points for about 10, scaled by character and a countryman. `noticeMove` notices every change of club by comparing `clubId` with `settledAt`, so transfer code need not do anything. The clock stops during the window and the holiday, so newcomers still feel it in the opening weeks. Academy promotions and returns to a known club are free. AI clubs pay the same price in `calcAiTeamPower`.
- **Check**: `npx tsx scripts/character-check.mts` must print PASS.

## 27. Saves (added Dec 2026, owner request)
- **One autosave per career**: `STATE.careerId` names it (`autoSlotId()` in `core/persistence.ts`). A new or imported career never writes over another one. Careers from before this keep the slot `autosave`.
- **Nothing leaks between careers**: `startCareerS18` and loading both call `resetState()` first. A new field of `GameState` gets its empty value in `blankState()` (`core/state.ts`) and needs no other reset.
- **A match is saved while it runs** (`autoSaveMatch`, called after each render): at once when phase or score changes, otherwise within 1.5 seconds. A refresh goes on from there, paused. Results must be applied by team id, because loaded teams are copies.
- **Check**: `npx tsx scripts/save-check.mts` must print PASS.

## 28. Wage Cap, Activity Log, Labels (added Dec 2026, owner request)
- **Wage cap** (`wageCapJt` in `financeEngine.ts`): at least 10% above the wages of the squad the manager takes over. It is a warning only and blocks nothing. After changing starting contracts or rosters, compare `wageBudgetJt` in `data/clubs.ts` with the real wage bill.
- **Activity log**: write only with `addLog(type, () => text)` from `core/activityLog.ts` and show it with `logText`. It stores both languages; the function runs twice, so it must have no side effects.
- **Draft verdict** uses the same steps up and down: 0.4, 2 and 6 (and -10 for a broken draft).

## 29. Board Goals (added Dec 2026, owner request)
- **One source**: `clubTarget(orgId)` in `engine/boardEngine.ts` holds what the board demands of a club. Club selection, job offers, the welcome letter, the Board page and the season review all read it. Never write a goal as separate text.
- **Secondary goals count** in the season review: derbies (at least as many wins as defeats) or youth (someone aged 20 or younger in at least 2 games), +4 or -4 confidence each; finances +4 or -8. Only tier 1 clubs with an entry in `RIVALRY_PAIRS` get the derby goal, the others the youth goal.
- **Dismissal** (softened at the owner's request, Dec 2026): confidence 10 or less, two missed mandatory goals in a row with confidence below 35, or three in a row. A league defeat costs 1 while the goal is still met, 3 far below it (three ranks, or last), otherwise 2. The Board page states the rule; change both together.
- **Check**: `npx tsx scripts/board-check.mts` must print PASS.

## 30. Money of AI Clubs (added Dec 2026, owner request)
- `engine/aiBudget.ts`: each window an AI club may spend 60% of its `budgetJt`, plus the fees it receives. Buyers and sellers are booked with `aiTransferFee`; ask `aiFreeJt` / `aiCanPay` before a club bids. Open bids for our players and races against us are set aside. Free agents cost no fee.
- Every new way for an AI club to buy a player must use these functions.
- **Check**: `npx tsx scripts/ai-budget-check.mts` must print PASS.

## 31. Line-up and Tactics Page (added Dec 2026, owner request)
- **Invariant**: `STATE.roster[0..4]` are the lanes EXP, JGL, MID, GOLD, ROAM and may be `null`; from slot 5 on are the reserves, without gaps. Never `splice`, `push` or read `.length` on the roster: use `engine/lineup.ts` (`removeFromSquad`, `addToSquad`, `movePlayer`, `autoLineup`, `squadCount`).
- **A player leaves**: a reserve with the same main role takes the lane, otherwise it stays empty. Empty lanes are shown on the map, in the sidebar and as a task on match day. If the manager ignores them, `fillEmptyLanes()` puts someone there just before the match and marks him `standIn`.
- **AI clubs** (`coverDeparture`, `coverAiGaps` in `engine/aiWorld.ts`): when a starter leaves they look at once for someone in the same role in their own MDL team, among free agents and in independent MDL teams, within their budget. A lane also counts as open when the import rule (two may start) keeps its only natural player out (`openLane`).
- **Squad page = information only**. Every action on a player (lane, training, promotion, renewal, sale, MDL) is on the Tactics page or in his profile. Do not add buttons back to the Squad tables.
- **Tactics page** (`ui/tacticsView.ts`, map in `ui/components/laneMap.ts`, our own drawing): at 1440x900 and 1602x832 nothing scrolls; extra content goes in a tab. Below 1180px one part at a time. Drag and drop must work with mouse and touch, and every move must also be possible with buttons.
- **Check**: `npx tsx scripts/lineup-check.mts` must print PASS.

## 32. Season Statistics (added Dec 2026, owner request)
- `engine/seasonStats.ts` books every MPL ID regular season game into `STATE.seasonStats`: simulated games through `recordSimulatedGame` (called by `simulateSeries` with context `REGULAR`), live games through `recordSeasonGame`. Playoffs, cups and international games do not count. A new way to play a league game must book it too.
- The box score of a simulated game has its own random numbers and never changes a result. Its level (kills, assists, turrets) follows the live engine; if you retune one, compare the other.
- The statistics start again in `launchSeason` and stay on show in the transfer window, like the league table (`shownSeason()`).
- The regular season MVP award goes to the leader of the MVP list.
- UI: `ui/seasonStatsView.ts`, tabs for players and clubs, six top fives each.
- **Check**: `npx tsx scripts/season-stats-check.mts` must print PASS.

## 33. Promised Contracts (added Dec 2026, owner request)
- While a `CONTRACT` promise is open, `renewalAskJt` is exactly the promised wage, and `renewPlayerContract` refuses anything lower without charging a bonus. Every screen that names his wage demand must use `renewalAskJt` / `promisedWageJt`, never a formula of its own.
- `bonusCreditJt` returns bonuses paid in older saves for contracts below the promise; they come off the next signing bonus.
- **Check**: `npx tsx scripts/future-check.mts` must print PASS.

## 34. Before the Match (added Dec 2026, owner request)
- `ui/prematchView.ts`: one screen without scrolling from 1000px wide (check 1534x690, 1280x720, 1440x900), one column at a time on a phone. Three columns in the order of the coach's decisions: line-up, plan, team talk. The owner tried the look of the player profile here and turned it down: keep the usual tiles, team plates and general UI rules.
- What we know about the opponent stands beside the choice it matters for. Details (options of a phase, a talk with one player, a substitution) open inside their column; never add a block below the columns.
- The opponent's plan is only what the analyst expects (section 16); his Turtle call is never read.

## 35. Player Database (added Dec 2026, owner request)
- **Where**: MPL first teams in `data/activeDatabase.ts`; MDL S14, free agents and clubs abroad in `data/players/realPlayers.ts`; invented players in `data/players/fictionalPlayers.ts`. The world stands as Season 18 opened (August 2026): later transfers are not applied. Only new careers read it; a running career keeps the players in its save. This section replaces the roster lists in Rule 01.
- **One person, one record**. Other nicknames and real names used as nickname go into `ALIASES`, never into a second row. Pairs in `NOT_THE_SAME` were checked by the owner and stay separate.
- **Never in the database**: players of women's teams, coaches and staff (`NOT_PLAYERS`). The MDL slot of ONIC Pertiwi, a women's team, is taken by the invented club Nusantara Muda.
- **Facts and estimates**: club, role and nationality of real players come from published rosters; roles marked `est` were never published. Potential and most ages are estimates for the game. Give real players no invented biography, and do not call a free agent in the game officially teamless.
- **Ratings from results** (`data/players/stats2026.ts`, `ratings.ts`): 222 real players carry their official per-game numbers of MPL ID S18, MDL ID S14, MPL PH S18 or MPL MY S18. They are compared within lane and league and few games count for little. **Individual play only (owner request, Dec 2026)**: 65% of the team's own level is taken out (`TEAM_CUT`), the season counts fully from about 45 games, and the career estimate (`ovr` in the lists, which knows about titles) only fills in where games are missing. Ratings must not repeat the real table; the six attributes follow from the way he plays. To change a rating, correct the numbers or the career estimate, never the result. Players without numbers (mostly free agents) rest on the career estimate alone.
- **Invented players**: the type (`KINDS`) shapes attributes, character, hero pool and durability, so its text must stay true for its numbers. Stories are read through `engine/playerAbout.ts` and never saved. Changing the lists or their order changes everybody after them.
- **Check**: `npx tsx scripts/database-check.mts` must print PASS.

## 36. The MPL List of Ten (added Dec 2026, owner request)
- `engine/mplList.ts`. A club may own any number of players. Four days before the regular season (`listDay()`) all nine clubs register at most ten, with at most three imports. The task `REGISTER` holds "Lanjut" and cannot be passed or delegated; only a run without a manager (`advanceDay` in scripts) takes the assistant's list.
- Everyone else plays in the MDL team of the club: `sentDown` keeps his first-team contract, he is still paid (`payroll()`), and he returns when the season ends (`recallAll()`). Players who came from the academy (`fromAcademy`) go back without one.
- After that, players move between the two teams at any time, always within ten. The market stays closed until the season ends. The same holds for AI clubs (`trimAiClub`).
- Move players only with `moveUp`, `moveDown` and `submitList`. Do not bring back a limit on the size of the squad or on call-ups.
- UI: `ui/registerView.ts`, page "Roster MPL".
- **Check**: `npx tsx scripts/register-check.mts` must print PASS. Scripts that play a season call `register()` from `scripts/lib/register.mts`.

## 37. Draft, Game, Break and Result (added Dec 2026, owner request)
- Every step of a match uses the frame of section 34 (`.pm`, shared helpers in `ui/matchLayout.ts`): both clubs on top, columns below, the way on at the bottom. From 1000px wide the page never scrolls; only the inside of a column may. Check 1534x690, 1280x720, 1440x900, 1000x700 and a phone (390x844).
- **Draft** (`ui/draftView.ts`): whose turn it is and all bans stay in the top tile. Only `.dr-pool` scrolls, and it returns to the top when the turn changes. After the last pick the pool makes room for the verdict and the start button.
- **Game** (`ui/matchView.ts`): map, players with commentary, coach column. A question at an automatic pause takes the place of the coach column. Never insert it above other content, because that moves everything under the manager's mouse.
- **Break**: report, then line-up or plan, then the talk. Line-up, plan and talk are the panels of `ui/prematchView.ts` (`lineup`, `plan`, `talk`); change them there for both screens.
- Pictures of heroes and players are optional packs: rows must look right without them.
- On a phone one column shows at a time; the draft keeps its turn and bans on screen.

## 38. Data Hub (added Dec 2026, owner request)

- **Record**: `engine/gameLog.ts` keeps every regular season game of all clubs (`STATE.gameLog`): picks in lane order, bans, plans, length, Turtles and Lords. Live games are logged at the end of `finishLiveGame`, simulated ones in `recordSimulatedGame`, which draws bans with its own random numbers and never changes a result. A new season keeps the last six games of each club (`before`) and uses them until a club has played three.
- **One plan per series**: `seriesKey` counts the place of a match in our season, so the plan a report predicts two weeks ahead is the plan they play. Cup games have a key of their own.
- **Stages**: 14 days before a match the early report, 7 days the full one, 2 days the final one (`REPORT_DAYS`). `STATE.oppWork` holds the analyst's days per series; the first series (`STATE.oppPriority`, else the next match) gets a full day, the others a share by his data skill. Video sessions go to the first series: `STATE.scout` for the next match, `STATE.oppPrep` for later ones. A letter (`opponent_week`) every Monday, no letter per stage.
- **Conclusions** (`engine/oppInsights.ts`) only use the record, estimates and what the report has reached. Every sentence has its number and says what to do.
- **No free knowledge**: signature heroes go through `knownSignatures`, lanes through `laneRead`, power through `powerRead`. Never show `signatureHeroes`, `roleRatings` or `power` of another club directly.
- Page: `ui/dataHubView.ts` (hub tab `ANALYSIS`), one screen on computers. Its other parts are in `ui/dataHubParts.ts` with the numbers from `engine/leagueData.ts`: **Tim kita** (advice, place among the clubs, factors, our draft, latest games), **Pemain** (every regular against the players of his lane, rating per game, heroes), **Liga** (club map, averages, heroes and meta). Ranks and shares come from `STATE.seasonStats`, whatever needs single games from the log; `lines` in a log entry is missing in older saves. Charts use one accent for us and grey for the others, draw at display size (text 12px) and have a table beside them. Check: `scripts/data-hub-check.mts`.

## 39. Squad Roles (added Dec 2026, owner request)

- `engine/squadRole.ts`: the promised role (`contract.squadRole`) alone decides what a player expects. **A reserve or prospect (`SUB`, `ACADEMY`) never complains about minutes**, not even after a whole season on the bench and however good or ambitious he is. Rotation speaks up after about 10 series, a starter after about 5, moved a little by character (`benchPatience`). Do not add another source of playing-time complaints that ignores `contentOnBench`.
- The coach can change a role at any time ("Ubah peran" on the profile and in Tactics). A smaller role disappoints once (`demotionCost`), settles an open complaint and is quiet afterwards; a bigger one gives nothing for free.
- Good players still ask more to sign as a reserve (`roleScore`, `renewalMood`): the price is paid at the table, not in the season.
- Check: `npx tsx scripts/squad-role-check.mts`.

## 40. Moneyball (added Dec 2026, owner request)

- The owner's definition: reading data well plus cheap and free players. Free agents stay plentiful, but good and poor ones look alike until somebody looks.
- **Impact** (`engine/playerValue.ts`, `impactOf`): what clutch, consistency and macro add beyond the OVR, about -8 to +8 and zero on average. It counts in every game of every club (`attributeEdge`, MDL power) and shows in game ratings. A point is worth a point of OVR. Never print the number; the UI says "di atas OVR-nya".
- **Hype**: name, club and MVP awards. `calcMarketValueJt` uses `perceivedOvr` (rating + hype), and so do rivals when they pick free agents. The name's bias is the same as the bias in what everybody sees of a player, so scouting corrects both.
- **Bargains** (`engine/bargains.ts`): needs data (this season, MDL, a trial, or last season), read by the analyst with an error by "Mengolah data" and the number of games. Lists cheap players who would help, free agents worth a trial, and our own overpriced players. Shown in Data Hub, Pemain, "Undervalued".
- **Trials** (`engine/trials.ts`): free agents only, 4 days (the first window has five), 3 places, a letter at the end; a rival may sign him meanwhile.
- AI clubs buy prospects for their potential (`interestedClub`) and take a few of the best known free agents per window (`takeFreeAgent`).
- Balance with GEEK's 1.2 M: untouched squad about 8th, best looking free agents about 6th, data with good staff about 5th and sometimes top four.
- Check: `npx tsx scripts/moneyball-check.mts`.

## 41. A Live Game That Runs (added Dec 2026, owner request)

- The engine still decides in steps of 15 seconds (`tickLiveGame`). Everything between two steps is `ui/liveStage.ts`: clock second by second, gold, waves, players, map, drawn on every frame. It only shows things. Never put a rule of the game there, and never let it write to `STATE`.
- **Clock**: `liveFraction()` in `core/state.ts` says how much of the running step has passed; a pause or another speed keeps it. A step lasts 3 s, 1.5 s, 0.75 s and 0.375 s at 1x, 2x, 4x and 8x (`BEAT_MS`).
- **Fights are drawn one step ahead** (`live.brawl`), so the players walk there first and the fight starts when they arrive. The chance per phase is the one the balance was tuned with.
- **Rendering**: during a live game `render()` patches the page with `ui/morph.ts` instead of replacing it. `data-k` names an element (a new name animates with `is-new`), `data-live` marks what the stage writes itself. Texts that count seconds go through `liveLines()`.
- A fallen base stays on screen for a moment (`ENDING_MS`), only when somebody watches; scripts and "Langsung ke hasil" finish at once.
- Reduced motion: players jump from place to place, the clock still runs.
- Check in the browser: the clock never moves more than one second per frame at 1x, players never jump, buttons survive a step, the page does not scroll from 1000px.

## 42. Charts of a Game (added Dec 2026, owner request)

- `ui/matchCharts.ts` draws every picture of a game: gold over time, totals, phases, what decided it, player against player. Live screen, break and result use the same functions.
- **Sides**: our club left or above in `--status-info`, the opponent right or below in `--status-loss`. Both are called by their short name. Never write "kita" or "lawan" on a match screen (draft, game, break, result); quotes of the coach may.
- A reason is shown as "DEWA +12.9" with a bar towards that club, never as a bare minus.
- `GameResultRecord` keeps `goldU`, `goldO`, `goldFlow` and `goldMarks` of live games. Old saves and quick games have none: the chart is left out.
- **Break**: report (summary, reasons, notes), players with hero against their opponent, talk. **Result**: a card per game picks the report on the right, which also has the players.
- SVG stretches with the tile; letters stand outside the stretched part. No inline styles.

## 43. Training Window and Load (added Dec 2026, owner request)

- A slot in the calendar is a button (`ui/trainingPicker.ts`) that opens every session with its effects. There is no list of sessions below the calendar any more. Colours say what a session is for: orange players, blue plan, violet opponent, green recovery; the name and icon say it too.
- `engine/trainingLoad.ts` forecasts each day from today: load, stamina of the first five in the evening, and whose body reaches its limit (`DURABILITY`). It uses `sessionStamina` and `nightRecovery` from `calendar.ts`, the same functions the day itself uses. Change stamina rules there only, never in the forecast.
- Training itself can now cause burnout (`checkBurnoutAfterTraining`, `TRAINING_STRAIN` 0.08 of the match risk) for anybody of the squad at his limit. Balanced programmes never get there; "Scrim padat" costs about ten burnouts a season, nearly all of them in matches.
- Check: `npx tsx scripts/training-load-check.mts`.

## 44. Draft Weights, Grades and Staff Advice (added Dec 2026, owner request)

- **Heroes decide the draft**: `WEIGHT` in `heroDraft.ts` puts meta, counters and synergy before mastery. A small hero pool costs at most 3 points and grows gradually below 78 (`unfamiliarPts`); there is no cliff and no grade it rules out.
- **Grade** (`draftGrade`): the whole draft, counters included, set in `evaluateHeroDraft` once both line-ups are known. A line-up with a real hole never gets past B. Grades must keep following the win rate.
- **Advice** (`engine/draftAdvisor.ts`): at every step of ours the staff play the draft to its end for a dozen heroes (`PLAYOUTS` times each, both clubs choosing on) and value the result with `evaluateHeroDraft`. The assistant leans to our side (synergy, plan, needs, pool; attributes drafting and tactical), the analyst to theirs (counters, favourites, meta, risk; his two skills). A weaker member misjudges more (`blur`).
- They only know scouted favourites (`knownOppPlayers`) and their style from 50% preparation. Never let advice use `getOppDraftPlayers` or the true plan.
- Advice is cached per step and uses its own seeds: rendering must never touch `STATE.rng`.
- "Serahkan ke staf" takes the first tip. Rivals think ahead in half of their turns with a shorter look (`rivalChoice`).
- Reasons state only what the engine counts. Labels on hero cards wrap and are never cut off.
- Check: `npx tsx scripts/draft-advice-check.mts`.
