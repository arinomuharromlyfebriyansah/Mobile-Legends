# RULE 01 — Active Roster Database (MPL ID S18), OVR Formula & Regen System

> The rosters below are superseded by AGENTS.md section 35 (database files and check script), and squad limits by section 36.

## 1. Strict Active-Only Roster Policy (Season 18 Baseline — Late 2026)
- Start Date: **Pre-Season / Week 1 of MPL Indonesia Season 18 (August 2026)**.
- **ONLY active 2026 players** are included. Every player has:
  `id, ign, fullName, nationality ('ID'|'PH'|'MY'), age, role ('EXP'|'JGL'|'MID'|'GOLD'|'ROAM'), secondaryRoles[], clubId, tier ('MPL'|'MDL'|'LFT'|'IMPORT'), contract: { wageMonthlyIDR, seasonsLeft, releaseClauseIDR, squadRole, isLoan, parentClubId, optionToBuyIDR }, attrs: { mechanics, macro, teamfight, heroPool, clutch, consistency }, potential (PA: 65..99), morale (0..100), fatigue (0..100), ambition (1..10), loyalty (1..10), signatureHeroes[], statsS18: { games, wins, mvps, uniqueHeroes }`.

## 2. Verified 9 MPL ID Season 18 Franchises (Initial Real Rosters — Liquipedia S18 Reference)
All 9 teams MUST be initialized with their real S18 active starters + documented subs:
1. **Bigetron by Vitality (`BTR`)** — S18 Champion (67G, 53.7% WR Playoffs Winner)
   - Starters: `Shogun` (EXP, ID, Finals MVP, 5 MVP, 16 heroes: Uranus/Freya/Yu Zhong), `Nnael` (JGL, ID, 4 MVP, Nolan/Hirara/Aulus), `Morenoo` (MID, ID, 3 MVP, Selena/Novaria/Zhuxin), `EMANN` (GOLD, PH, 18 heroes: Cici/Chou/Claude), `Finn` (ROAM, ID, Gloo/Marcel/Atlas). Coach: `Bam`.
2. **Natus Vincere (`NAVI`)** — S18 Runner-Up (53G, 64.2% WR)
   - Starters: `Karss` (EXP, ID), `Joshua` (JGL, ID, Rookie of the Season, 6 MVP, Hirara/Paquito), `Jiizee` (MID, ID, 2 MVP, Zhuxin/Valentina/Lylia), `Zeonn` (GOLD, ID), `Aprho` (ROAM, ID, 2 MVP, 16 heroes: Marcel/Belerick/Gatotkaca).
   - Subs: `Febbb` (EXP, ID), `Andoryuuu` (JGL, PH).
3. **Team Liquid ID (`TLID`)** — S18 3rd Place (53G, 64.2% WR)
   - Starters: `Aran` (EXP, ID, First Team Winner, Barats/Freya/Minotaur), `Kevin` (JGL, ID, Regular Season MVP & Most Improved Player), `Drichel` (MID, ID, Zhuxin/Zetian/Selena), `Keven` (GOLD, ID), `Lyoni` (ROAM, ID).
   - Academy (`Team Liquid Academy ID`): `Widy` (ROAM, ID, MDL S14 First Team Winner — promotable/buyable!).
4. **Alter Ego (`AE`)** — S18 4th Place
   - Starters: `Nino` (EXP, ID), `Yazukee` (JGL, ID), `Hijumee` (MID, ID), `Arfy` (GOLD, ID), `alekk` (ROAM, ID). Coach: `Xepher`.
   - Academy (`Alter Ego X`): `Radoo` (EXP), `Fawndeer` (EXP), `Kyzenn` (JGL), `Fadlyy` (MID), `Tgarzyy` (GOLD), `Alvinn` (ROAM).
5. **ONIC (`ONIC`)** — S18 5th–6th Place
   - Starters: `Lutpiii` (EXP, ID), `Kairi` (JGL, PH, S18 Dream Team), `S A N Z` (MID, ID), `Kelra` (GOLD, PH, S18 Dream Team), `Kiboy` (ROAM, ID).
   - Subs: `Killuaa` (MID, ID), `SamueL` (ROAM, ID).
   - Transfer-Listed / Inactive Active-Contract: `Skylar` (GOLD, ID — high OVR, high demand on transfer market!). Coach: `Yeb` / `Adi`.
6. **EVOS (`EVOS`)** — S18 5th–6th Place
   - Starters: `Rendyy` (EXP, ID), `Alberttt` (JGL, ID), `Ryzaa` (MID, ID), `Erlan` (GOLD, ID), `Muezzaa` (ROAM, ID).
7. **Dewa United Esports (`DEWA`)** — S18 7th Place
   - Starters: `QINN` (EXP, PH), `Hazle` (JGL, ID), `Octa` (MID, ID), `Maybeee` (GOLD, ID), `Itoshi Kesu` (ROAM, ID).
8. **RRQ Hoshi (`RRQ`)** — S18 8th Place
   - Starters: `Lynchh` (EXP, ID), `Faviannn` (JGL, ID), `Rinz` (MID, ID), `Sutsujin` (GOLD, ID), `Idok` (ROAM, ID). Coach: `Khezcute`.
9. **Geek Fam ID (`GEEK`)** — S18 9th Place
   - Starters: `MarceL` (EXP, ID), `Maykids` (JGL, ID), `A B O Y` (MID, ID), `KennzyySkie` (GOLD, ID), `Frenzyy` (ROAM, ID).
   - Subs: `Febriii` (EXP, ID), `Nazara` (JGL, ID).

## 3. Additional Active Scouting Pools (For Off-Season Transfer Market)
1. **MDL Indonesia S14 Pool (9 Affiliated Academy Teams + Independent Teams):**
   - Affiliated: `Bigetron Academy`, `NAVI Junior`, `Team Liquid Academy ID`, `Alter Ego X`, `ONIC Prime`, `EVOS Icon`, `Dewa United Heka`, `RRQ Sena`, `Geek Fam ID Jr`.
   - Independent MDL teams: `Kagendra`, `Ixon TRB`, `VL Team`, `Shadow Esports`.
   - Each MDL team must have a full 5-man roster (OVR 68–82, high Potential 78–93, cheap wages & buyouts).
2. **Active 2026 Free Agents / LFT Pool:**
   - Include real active/LFT 2026 players not currently starting in MPL ID S18 (e.g., `Skylar` [Transfer-Listed at ONIC], `Caderaa`, `Gobs`, `Zeltron`, `Vincentt`, `Mas4Ko`, `Kyy`, `Luke`, `Branz`, `Swaylow`, `Reyy`, `Xorizo`, `Toyy`, `Dyrennn`, `Savero`, `Fluffy`, `Anavel`, `Baloyskie`, `Pheww`).
3. **Active Foreign Import Pool (MPL PH S18 & MPL MY S18):**
   - Real active stars scoutable from abroad (e.g., PH: `Domeng` [Aurora PH, FMVP], `Jaypee` [TLPH, MVP], `Bennyqt`, `Kayn`, `Lansu`, `Sionnn`, `Tracy`; MY: `Kramm` [SRG, FMVP], `Error 404` [Team Vamos, MVP], plus full active rosters of top PH/MY clubs).
   - **IMPORT QUOTA RULE:** Maximum **2 non-Indonesian (`nationality !== 'ID'`) players** allowed in the active 5-man starting lineup per match (and max 3 foreign players on the total club roster). Enforce strictly in Squad Selection & Transfer Validation!

## 4. Multi-Attribute FM OVR Formula (Dynamic!)
Each player has 6 attributes (`1` to `99`): `mechanics`, `macro`, `teamfight`, `heroPool`, `clutch`, `consistency`.
**Role-Weighted OVR Formula:**
- `EXP`:   `0.22*mechanics + 0.18*macro + 0.24*teamfight + 0.14*heroPool + 0.12*clutch + 0.10*consistency`
- `JGL`:   `0.26*mechanics + 0.20*macro + 0.16*teamfight + 0.14*heroPool + 0.14*clutch + 0.10*consistency`
- `MID`:   `0.18*mechanics + 0.24*macro + 0.22*teamfight + 0.16*heroPool + 0.10*clutch + 0.10*consistency`
- `GOLD`:  `0.26*mechanics + 0.12*macro + 0.20*teamfight + 0.14*heroPool + 0.16*clutch + 0.12*consistency`
- `ROAM`:  `0.12*mechanics + 0.28*macro + 0.26*teamfight + 0.14*heroPool + 0.10*clutch + 0.10*consistency`

**S18 Realistic Initial OVR Calibration (Strict Scale):**
- S18 MVP / Finals MVP / Superstars (`Kevin`, `Shogun`, `Kairi`, `Kelra`, `Aran`, `EMANN`): **88 – 93 OVR** (leave headroom up to 99 for peak multi-season growth!).
- Strong Playoff Starters (`Nnael`, `Morenoo`, `Joshua`, `Aprho`, `S A N Z`, `Kiboy`, `Alberttt`, `Faviannn`, `Nino`): **82 – 87 OVR**.
- Solid MPL Starters / Mid-Table (`Rendyy`, `Erlan`, `QINN`, `Rinz`, `Idok`, `Hijumee`, `Drichel`, `Karss`, `Zeonn`): **77 – 82 OVR**.
- Lower-Table / Rookies / Subs (`Lynchh`, `MarceL`, `Frenzyy`, `Killuaa`, `Febbb`): **72 – 77 OVR**.
- MDL Prospects: **66 – 76 OVR** (with `potential` up to **94** for rare wonderkids!).

## 5. Dynamic Evolution, Age Curve & Academy Newgen/Regen System
At the end of every season (transition S18 → S19 → S20...):
1. **Age Increment:** Every player `age += 1`.
2. **Age Curve & Dynamic Attributes:**
   - **Age 16–20 (Wonderkid/Growth):** Fast growth (`+1` to `+4` per stat toward `potential`) amplified by playing time & average match rating (`>= 7.5` rating gives bonus growth).
   - **Age 21–24 (Prime Peak):** Moderate growth (`0` to `+2`) if performing well; `macro` & `consistency` peak here.
   - **Age 25–26 (Veteran):** `mechanics` begins slight decline (`-1` to `-2`), while `macro` & `clutch` can hold steady or `+1`.
   - **Age 27+ (Twilight & Retirement):** `mechanics` & `teamfight` drop `-2` to `-4`/season; increasing chance of announcing retirement (15% at 27, 35% at 28, 65% at 29, 100% at 31). Retiring legends optionally become **New Coaches**!
3. **Academy Newgen / Regen Spawner:**
   - Every Off-Season, generate **15–20 new 16–18 y.o. Newgen players** (Indonesian realistic esports IGNs + 2–3 PH/MY youth prospects) across MDL teams & Youth Academies so the league stays balanced forever.
   - Include a 5% chance per off-season to spawn a **"Generational Wonderkid"** (`age: 16-17, OVR: 74-78, potential: 93-97`) flagged by Scout Reports!