# RULE 02 — Club Economy, Off-Season Transfer Window (FM Negotiation + Loans), AI & Morale

## 1. Realistic Tiered Club Finances (Currency: IDR)
All monetary values stored in integer **IDR (Millions — `Jt`)** and formatted cleanly (e.g., `Rp 2,50 M` or `Rp 450 Jt`).
- **Tier 1 (Powerhouse Orgs):** `ONIC`, `RRQ Hoshi`, `EVOS`, `Bigetron by Vitality`, `Team Liquid ID`, `Natus Vincere`
  - Starting Transfer Budget: **Rp 3.500 Jt – Rp 5.000 Jt** | Monthly Wage Budget: **Rp 250–350 Jt/bln** | Prestige: **82–92**.
- **Tier 2 (Upper-Mid Orgs):** `Alter Ego`, `Dewa United Esports`
  - Starting Transfer Budget: **Rp 2.000 Jt – Rp 2.800 Jt** | Monthly Wage Budget: **Rp 160–220 Jt/bln** | Prestige: **72–78**.
- **Tier 3 (Underdog / Moneyball Org):** `Geek Fam ID`
  - Starting Transfer Budget: **Rp 1.200 Jt** | Monthly Wage Budget: **Rp 120 Jt/bln** | Prestige: **66**.

### Revenue & Expense Streams (Per Season — 1 Season = 6 Months)
- **Income:**
  - **Real MPL ID Prize Pool (Total Rp 4.860 Jt):** 1st `Rp 1.301 Jt`, 2nd `Rp 917 Jt`, 3rd `Rp 651 Jt`, 4th `Rp 490 Jt`, 5–6th `Rp 350 Jt`, 7th `Rp 238 Jt`, 8th–9th `Rp 231 Jt`.
  - **International Prize Pool (MSC / M-Series):** Tiered bonus up to `Rp 4.500 Jt` for World Champions.
  - **Sponsor & Fanbase Income:** Paid at start of each season, scales dynamically with `club.prestige` & `club.fanbase` (boosted by winning trophies & signing star players).
  - **Player Sales / Loan Fees.**
- **Expenses:**
  - **Player Monthly Wages × 6 months** + **Coaching/Analyst Staff Upkeep** + **Gaming House / Bootcamp Maintenance** + **Transfer Fees & Signing Bonuses**.
- **Contract Expiry:** Contracts run 1 to 4 seasons. Players with `0 seasonsLeft` at Off-Season become **Free Agents (Bosman — Rp 0 transfer fee)** unless renewed!

## 2. Transfer Window Timing Rule
- **STRICTLY OFF-SEASON ONLY** (opens immediately after International Tournament / Playoffs end, lasts **6 Transfer Days / Phases** before Pre-Season Cup & next MPL Season begins).
- **During Regular Season:** Inter-club transfers are **LOCKED**. Clubs may ONLY:
  1. Promote/demote players between their own MPL main roster and affiliated **MDL Academy** team (max 2 call-ups per season).
  2. Sign an unattached Free Agent ONLY in an emergency if active roster drops below 5 players.

## 3. Full FM Negotiation Engine (Combination B + C)
### A. Permanent Transfer (2-Stage Process)
1. **Stage 1 — Club-to-Club Negotiation:**
   - Options: **Cash Transfer Fee**, **Player + Cash Swap Deal** (offer one of your players to reduce cash!), or **Trigger Release Clause** (instant club acceptance).
   - Selling AI club evaluates: `MarketValue(player)` × `(1.3 if Key Starter else 0.9)` × `(1.25 if Rival Club)` × `(0.7 if Player Unhappy or 1 season left)`.
   - Selling club can **Accept**, **Reject**, or send a **Counter-Offer** (max 3 rounds before talks collapse!).
2. **Stage 2 — Player Contract Negotiation:**
   - Negotiate: **Monthly Wage**, **Contract Length (1–4 seasons)**, **Signing Bonus**, and **Squad Role Promise** (`Star Player`, `Regular Starter`, `Rotation`, `Prospect`).
   - **Player Acceptance Check** evaluates: Club Prestige vs Player Ambition, Wage Offer vs Expected Wage, International Qualification, and Role Promise.
   - **AI Bidding Wars:** If 2+ clubs get bids accepted for the same player, the player compares all offers and picks the best combination of Prestige + Wage + Role Promise!

### B. Loan Deals (Option C)
- Request a **1-Season Loan** for any non-key player or MDL prospect from another club.
- Negotiate: **Loan Fee**, **Wage Split % (50%–100%)**, and optional **Option-to-Buy Fee** (can be triggered permanently at end of season!).

## 4. Autonomous AI Transfer Market & Rumor Mill
- During each of the 6 Off-Season Transfer Days, all 8 AI clubs autonomously:
  - Identify their weakest lane (`roleRating < clubTargetOVR`) or expiring contracts.
  - Renew their own key stars before expiry.
  - Bid on MPL rivals, poach top-performing MDL stars, sign PH/MY imports (respecting 2-import limit), and **submit real Transfer/Loan offers to buy YOUR players** (which appear in your Inbox for you to Accept, Counter, or Reject!).
  - Broadcast updates to the **Transfer News Feed** (Rumors, Official Signings, Record Buyouts, Bidding War Alerts).

## 5. Player Morale, Ambition & Locker Room Dynamics
- **Morale (`0..100`):** Directly applies a `-4%` to `+4%` modifier to in-game effective performance.
  - Boosted by: Winning streaks, getting MVP, starting games, contract renewal, winning trophies.
  - Damaged by: Losing streaks, broken playing-time promises, rejected transfer request to a bigger club, extreme fatigue (`> 80`).
- **Playing Time Promise Tracker:** If a player promised `Star Player` is benched for `>= 3` consecutive series, status turns `Unhappy` → sends Inbox complaint → demands Transfer Listing!
- **Team Chemistry (`0..100`):** Replaces instant static org-only chemistry. Starts high for real S18 teammates who have played together; drops when new signings join and grows gradually through **Matches Played Together** and **Team Synergy Scrims**!