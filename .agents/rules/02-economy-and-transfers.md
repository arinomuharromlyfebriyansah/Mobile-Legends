# RULE 03 — Match Engine (A+B+C), Hero Draft, Scrims, Board & Annual Calendar

## 1. Full 5v5 Hero Draft Engine & Dynamic Meta Patches (Feature B)
- **Hero Database (`src/data/heroes.ts`):** Minimum **45 real MLBB heroes** anchored on the real MPL ID S18 meta (e.g., `Freya, Atlas, Hirara, Paquito, Fanny, Marcel, Nolan, Zhuxin, Esmeralda, Carmilla, Uranus, Masha, Selena, Belerick, Aulus, Gloo, Melissa, Barats, Alice, Eudora, Cici, Chou, Claude, Novaria, Yu Zhong, Gatotkaca, Minotaur, Zetian, Valentina, Lylia, Brody, Moskov, Fredrinn, Joy, Ling, Hayabusa, Arlott, Terizla, Tigreal, Khufra, Mathilda, Harith, Beatrix, Karrie, Granger`).
- **Hero Attributes:** `id, name, roles[], archetypes ('AGGRO'|'OBJ'|'SCALE'|'PICKOFF'), baseMetaTier (S|A|B|C), counters[], synergizesWith[]`.
- **Dynamic Seasonal Meta Patch Shift:** Every new season (S18, S19, S20...), generate a **Patch Note** (e.g., *Patch 2.2.20 — Assassin Jungle Buff & Tank Nerf*) that buffs 6–8 heroes and nerfs 6–8 heroes, announced in Inbox!
- **Draft Phase Sequence (Authentic 10-Ban Tournament Draft):**
  - Ban Phase 1 (3 bans each) → Pick Phase 1 (3 picks each) → Ban Phase 2 (2 bans each) → Pick Phase 2 (2 picks each).
  - Players can run **Interactive Manual Draft** OR click **Delegate Draft to Coach** (Coach drafts intelligently based on player Signature Heroes, Counter-Picks, and Meta Tier).
  - **Draft Advantage Score** computed from: Hero Meta Tier + Player's Signature Hero Proficiency (`+3` to `+6` if signature, `-4` if outside hero pool) + Counter-Pick Score + Team Composition Archetype Synergy!

## 2. Tactics + Interactive Live Match Engine (Features A + C)
### Pre-Match Tactical Setup (Feature A)
- **Tactical Stance (Rock-Paper-Scissors):**
  - `Early Snowball (AGGRO)` beats `Late Scaling (SCALE)`
  - `Objective Control (OBJ)` beats `Early Snowball (AGGRO)`
  - `Late Scaling (SCALE)` beats `Objective Control (OBJ)`
  - `Balanced Meta` (steady consistency, resists hard counter)
- **Draft Priority Focus:** `EXP Split`, `Jungle Invade`, `Mid-Roam Gank`, or `Protect Gold Lane`.
- **Annual Map Mechanic (Random per game, real 2026 MLBB rules):** `Revealing Wisps`, `Healing Turtle`, `Golden Turret`, or `Flying Cloud` (adds subtle tactical modifier to gameplay!).
- **Coach Perks:** Transparent real coach bonuses (Playoff Aura, Decider Clutch, Aggro/Obj/Scale Mastery, Lane Diff, Moneyball, Momentum).

### Live Match Simulation & Between-Game Coaching (Feature C)
- Each game in a **Bo3 / Bo5 / Bo7** series simulates minute-by-minute (`0:00` to `12:00–25:00`) with playback speed controls (`1x`, `2x`, `4x`, `Instant Skip`):
  - **2D Tactical Minimap (`canvas` / SVG):** Visual Land of Dawn lanes (Top/Mid/Bot, River, Turtle/Lord pits, 9 Turrets per side, Base Crystal) showing animated hero dots, objective alerts, turret destructions, and teamfight bursts!
  - **Live Stats Panel:** Team Gold Lead Graph, Kill Score, Turret Count, Turtle/Lord Count, live **Player KDA & Match Rating (`4.0 – 10.0`)** determining Game MVP!
  - **Between-Game Tactical Hub (After Game 1, 2, ...):**
    - Inspect who carried / struggled in the previous game.
    - Call **Tactical Timeout** (small morale/focus boost once per series).
    - **Swap Substitutes (6th/7th man)** between games of the same series!
    - Change **Tactical Stance**, **Draft Priority**, and target-ban the enemy carry's hero in the next draft!

## 3. Weekly Scrims, Training & Fatigue/Burnout
Between MPL match weeks, managers allocate **1 Weekly Focus** (plus optional Individual Hero Pool training):
- `Mechanics Drill` (+Mechanics XP, Fatigue +14)
- `Macro & Objective Scrim` (+Macro XP, +Chemistry, Fatigue +12)
- `Teamfight & Synergy Scrim` (+Teamfight XP, ++Chemistry, Fatigue +14)
- `Hero Pool Expansion` (+Hero Pool XP / learn new Meta Hero, Fatigue +10)
- `Rest & Mental Recovery` (Fatigue -28, +Morale +10)
- **Burnout Rule:** If a starter enters a match with `fatigue >= 75`, they suffer `-6%` to `-12%` performance penalty and risk a **1-Week Burnout/Wrist Strain** status!

## 4. Board Expectations, Confidence & Job Security (Sacking + Job Market)
- At the start of every season, the Club Board sets **Mandatory Objectives** based on Club Tier & Finances (e.g., ONIC/BTR: *"Top 2 & International Qualification"*; Geek Fam: *"Avoid 9th Place / Build Youth"*).
- **Board Confidence (`0..100`):** Starts at `60`. Moves up/down after rivalry matches (*El Clasico*, *Royal Derby*), weekly standings, finances, and playoff results.
- **Sacking & Job Market:**
  - If Board Confidence drops to `<= 10` at season end (or fails the mandatory goal 2 seasons in a row with confidence below 35, or 3 seasons in a row) → **YOU ARE SACKED!**
  - Sacked managers do NOT get Game Over — you enter the **Manager Job Market** where clubs with vacant/underperforming seats offer interviews based on your **Manager Reputation**, letting you rebuild your career at another franchise (true Football Manager journey!).

## 5. Complete Annual Competitive Calendar (Infinite Multi-Season Loop)
1. **Phase 1 — Pre-Season Cup (1 Week):** Short 4-team or 8-team Invitational / Scrim Cup to test new transfers and build initial Chemistry.
2. **Phase 2 — MPL ID Regular Season (9 Weeks, 16 Bo3s Double Round-Robin):**
   - Runs in parallel with **MDL Indonesia** (16 teams Swiss → 8-team Playoffs) simulated automatically in the background so you can scout live MDL stats, MVPs, and rising wonderkids!
3. **Phase 3 — MPL ID Playoffs (Top 6 Hybrid Double Elimination):**
   - Round 1 Play-In (Bo5: #3v#6, #4v#5) → Upper Semis (Bo5) → UB Final (Bo5) / LB Semi (Bo5) → LB Final (Bo7) → **Grand Final (Bo7)**. Top 2 qualify for International Stage!
4. **Phase 4 — International Championship:**
   - **Odd Seasons (S19, S21...):** **MSC / Esports World Cup** (Top 2 MPL ID + Top PH, MY, EECA, MENA, CN, LATAM teams).
   - **Even Seasons (S18, S20...):** **M-Series World Championship** (M8, M9, M10... Group/Swiss → Knockout Bo5/Bo7).
5. **Phase 5 — End-of-Season Awards, Progression & Off-Season Transfer Window (6 Days):**
   - Season Awards (Reg Season MVP, Finals MVP, Rookie of the Season, First Team, Best Coach).
   - Prize Pool & Sponsor Settlement → Age Curve Evolution & Retirements → **Academy Newgen Spawns** → **New Seasonal Meta Patch Announcement** → **6-Day Off-Season Transfer Window** (Negotiations, Swaps, Loans, Renewals, AI Transfers) → Board Review → Next Season Begins!