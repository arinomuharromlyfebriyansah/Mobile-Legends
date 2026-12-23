# Antigravity IDE Execution Prompts (Build Step-by-Step)

> **Instruksi:** Jalankan 1 Phase per sesi Agent. Setelah setiap Phase selesai, tes langsung di Browser Preview Antigravity dan pastikan 0 console errors sebelum lanjut ke Phase selanjutnya.

---

## PHASE 1 — Foundation, FM Dashboard Shell, IndexedDB & Real S18 Database
**Prompt untuk Antigravity:**
> Read `AGENTS.md` and `.agents/rules/01-database-and-ovr.md` strictly.
> Build Phase 1 of **MPL ID Esports Manager** using pure Vanilla HTML5, CSS3, and ES Modules (ZERO frameworks, ZERO build tools):
> 1. Create the full directory structure defined in `AGENTS.md` (`index.html`, `css/`, `js/state/`, `js/data/`, `js/engine/`, `js/ui/`).
> 2. Implement `js/data/clubs.js`, `js/data/players.js`, `js/data/coaches.js`, and `js/data/international.js` with 100% REAL active Season 18 rosters (all 9 MPL ID S18 teams + subs + coaches, 9 affiliated MDL ID S14 academy teams + 4 independent MDL teams, active 2026 Free Agents/LFT, and active PH/MY import pool). NO spinning wheel, NO retired legends.
> 3. Implement `js/engine/ovr.js` with the exact 6-attribute Role-Weighted OVR formula, realistic S18 ratings, and an SVG 6-axis Radar Chart component (`js/ui/components/radarChart.js`).
> 4. Implement `js/state/persistence.js` using IndexedDB multi-slot career saves (fallback `localStorage`) + Export/Import `.json` save file + Bilingual ID/EN toggle (`js/i18n.js`).
> 5. Build the **New Career Club Selection screen** (pick any of the 9 MPL ID S18 franchises showing real roster, budget tier, prestige, and board goals) and the **Football Manager Dark Data-Dense Dashboard** (left sidebar: Dashboard/Inbox, Squad, Tactics, Schedule, Competitions, Transfers, Academy/MDL, Finances, Board, Hall of Fame).
> 6. Build the **Squad Screen** (starters/subs management, strict Import Quota max-2 foreign starters validation, click any player to inspect their 6-stat Radar Chart, S18 stats, contract, morale, and fatigue).
> Verify in browser with zero console errors.

---

## PHASE 2 — Calendar, Regular Season (MPL + Parallel MDL), Scrims, Tactics & Playoffs
**Prompt untuk Antigravity:**
> Read `AGENTS.md` and `.agents/rules/03-match-draft-and-career.md`.
> Build Phase 2 — The Core Competitive Season & Weekly Management Loop:
> 1. Implement `js/engine/calendar.js` generating the full annual loop: Pre-Season Cup → 9-Week MPL ID Double Round-Robin (exact 16 Bo3 matches per team) running in parallel with **MDL Indonesia** (16 teams Swiss → 8-team Playoffs) → Top 6 Hybrid Double Elimination Playoffs (Bo5, LB Final & Grand Final Bo7) → International Stage (Even seasons = M-Series M8/M9..., Odd seasons = MSC/EWC).
> 2. Implement `js/engine/training.js` (Weekly Scrim/Training focus vs Fatigue/Burnout risk & Team Chemistry growth) + `js/engine/moraleEngine.js` (Morale, Playing Time Promise tracking, Inbox alerts for unhappy players).
> 3. Implement the **Competitions Screen** (live MPL ID Standings with Top-6 cutoff, Match Schedule, Playoff Bracket visual, International Bracket visual, and a dedicated **MDL Indonesia Live Standings & Top Scorers/MVPs tab** for scouting).
> 4. Implement **Quick Sim** & basic series resolution so a full season from Pre-Season → S18 Finals → M8 World Championship can be played cleanly end-to-end (we will upgrade to full 5v5 Hero Draft + 2D Live Match in Phase 3).
> Verify a full simulated season completes cleanly and auto-saves to IndexedDB.

---

## PHASE 3 — 5v5 Hero Draft Engine, Meta Patches & 2D Live Match Interaktif
**Prompt untuk Antigravity:**
> Read `.agents/rules/03-match-draft-and-career.md` Sections 1 & 2.
> Build Phase 3 — The Full Interactive Matchday Experience (Features A + B + C):
> 1. Implement `js/data/heroes.js` (45+ real MLBB S18 meta heroes with roles, archetypes, counters, synergies, and seasonal Patch Meta Tier) + seasonal Patch Note generator.
> 2. Implement `js/engine/draftEngine.js` and `js/ui/views/draftView.js`: authentic **10-Ban Tournament Pick & Ban Phase** (3 bans, 3 picks, 2 bans, 2 picks) with both Manual Draft mode and "Delegate to Coach" AI button, showing real-time Hero Proficiency (Signature Hero bonuses), Counter-Pick alerts, and Composition Archetype Synergy.
> 3. Implement `js/engine/matchEngine.js` and `js/ui/components/minimap2d.js`: **Minute-by-minute Live Match Simulation** featuring a live HTML5 Canvas 2D Land of Dawn minimap (lanes, turrets, Turtle/Lord objectives, moving hero dots, teamfight flashes), live Gold Difference chart, live player KDA & Match Ratings (`4.0–10.0`), Annual Map Mechanic indicator, and playback speeds (`1x`, `2x`, `4x`, `Skip Game`).
> 4. Implement the **Between-Game Tactical Hub** during Bo3/Bo5/Bo7 series: call 1x Tactical Timeout, swap 6th/7th-man Substitutes between games, adjust Tactical Stance (RPS) & Draft Priority, and inspect previous game's MVP/stats before entering the next draft.
> Verify an entire interactive Bo3 match (Draft → Live 2D Game 1 → Sub/Tactic Adjustment → Game 2) runs smoothly with zero errors.

---

## PHASE 4 — Finances, Off-Season Transfer Window (FM Negotiation + Loans), AI Market & Regens
**Prompt untuk Antigravity:**
> Read `.agents/rules/01-database-and-ovr.md` (Section 5) and `.agents/rules/02-economy-and-transfers.md`.
> Build Phase 4 — Full Football Manager Off-Season Economy & Transfer Market:
> 1. Implement `js/ui/views/finances.js`: complete IDR financial ledger (Transfer Budget, Monthly Wage Bill, Sponsor/Fanbase income, Real MPL ID Rp 4.86M Prize Pool distribution, Contract Expiry tracker with Renew Contract negotiations).
> 2. Implement `js/engine/transferEngine.js` and `js/ui/views/transfers.js` (**STRICTLY OFF-SEASON ONLY — 6 Transfer Days**):
>    - Advanced Scouting Filter (filter by MPL / MDL / Free Agent / PH-MY Import, Role, Age, OVR, Contract Expiry, Wage).
>    - **2-Stage Permanent Transfer Negotiation:** Stage 1 Club Fee / Player+Cash Swap Deal / Release Clause with Counter-Offers; Stage 2 Player Contract (Monthly Wage, 1–4 Seasons, Signing Bonus, Squad Role Promise) evaluated against Club Prestige & Player Ambition, including **AI Bidding Wars**.
>    - **Loan System:** 1-Season Loan with Wage Split % and optional Option-to-Buy clause (triggerable at end of season).
>    - Enforce **Import Quota** (max 2 foreign starters, max 3 foreign on roster) during transfer confirmation.
> 3. Implement the **Autonomous AI Transfer Engine**: all 8 AI clubs negotiate transfers, raid MDL stars, sign imports, send incoming bids to buy YOUR players (actionable in Inbox!), and populate a live **Transfer News Feed & Rumor Mill**.
> 4. Implement **Season Transition Engine** (`S18 → S19 → S20...`): Season Awards, Age Curve dynamic stat progression/regression, Veteran Retirements (retiring stars can become Coaches!), **15–20 Academy Newgen/Regen spawns** (including rare Generational Wonderkids), and New Seasonal Meta Patch Shift.
> Verify transitioning from S18 → Off-Season Transfers → S19 Pre-Season works cleanly with mutated rosters and dynamic OVR changes.

---

## PHASE 5 — Board Expectations, Sacking & Job Market, Hall of Fame & Polish
**Prompt untuk Antigravity:**
> Read `.agents/rules/03-match-draft-and-career.md` Section 4 and `AGENTS.md`.
> Build Phase 5 — Career Longevity, Board Pressure & Final Polish:
> 1. Implement `js/engine/boardEngine.js` and `js/ui/views/board.js`: dynamic Board Objectives per club tier, Board Confidence Meter (`0–100`) reacting to rivalry matches (*El Clasico* EVOS vs RRQ, *Royal Derby* ONIC vs RRQ), finances, and standings.
> 2. Implement **Sacking & Manager Job Market**: if Board Confidence hits `<= 10` at season review or consecutive mandatory goals fail, fire the manager and open the Job Market where clubs with vacancies offer interviews based on Manager Reputation & Trophy Cabinet.
> 3. Implement **Inbox System** (filterable news: Transfer Bids, Unhappy Player Complaints, Scout Wonderkid Alerts, Patch Notes, Board Warnings, Season Awards) + **Hall of Fame / Career History** (track Champions, MVPs, Transfer Records, Manager Trophy Cabinet across infinite seasons).
> 4. Perform final UX & QA pass: test ID/EN language toggle across all screens, verify Export/Import `.json` save restores exact state, test mobile/desktop responsive layout, and verify zero console errors across a 2-season playthrough (S18 → S19).