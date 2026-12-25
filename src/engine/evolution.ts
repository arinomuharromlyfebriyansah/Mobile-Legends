import type { AttrKey, Coach, Nationality, OffSeasonReport, Player, Role, TacticalStyle } from '../types';
import { convertDay } from './seasonCalendar';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { addToSquad, LANES, removeFromSquad, slotOf, squadCount } from './lineup';
import { MDL_CLUBS } from '../data/activeDatabase';
import { canonicalPlayer, ROLES } from '../data/rosters';
import { calcRoleOvr, generatePlayerAttrs, generatePlayerBio } from './ovr';
import { offSeasonDevelopment } from './development';
import { initPlayerDyn } from './team';
import { recallAll } from './mplList';
import { realStaffId } from '../data/staff/realStaff';
import { runStaffTurnover, staffInfo } from './staffCareer';

const ID_NEWGEN_PREFIX = [
  'Kenz', 'Raka', 'Zey', 'Nyx', 'Vex', 'Arka', 'Saka', 'Bimo', 'Rexo', 'Lumi',
  'Kael', 'Danz', 'Tobi', 'Yuki', 'Miko', 'Zaki', 'Niko', 'Fayy', 'Ariz', 'Raff',
  'Haro', 'Sora', 'Kiro', 'Jex', 'Vann', 'Nero', 'Kuro', 'Orin', 'Faro', 'Zeno'
];
const ID_NEWGEN_SUFFIX = ['', 'zz', 'yy', 'ii', 'x', 'oo', 'kun', 'zky', 'nn', 'a'];
const PH_MY_NEWGEN_IGNS = [
  'Kiel', 'YawiJr', 'Jeyz', 'Ryuu', 'Cael', 'Zyro', 'Kenji', 'Vash', 'Renz', 'Aki',
  'Migo', 'Xander', 'Syon', 'Haze', 'Kazu', 'Zedric'
];

const COACH_PERK_POOL: { perkId: Coach['perkId']; tag: string; desc_id: string; desc_en: string }[] = [
  { perkId: 'PLAYOFF', tag: 'Playoff Mentor', desc_id: '+4.5 Power khusus di babak Playoff & Turnamen Internasional', desc_en: '+4.5 Team Power in Playoffs & International Championship' },
  { perkId: 'CHEM', tag: 'Locker Room Boss', desc_id: 'Meningkatkan bonus Chemistry sebesar 1.5x + bonus dasar +1.5', desc_en: 'Multiplies Team Chemistry bonus by 1.5x plus +1.5 flat synergy' },
  { perkId: 'OBJ_BOOST', tag: 'Macro Tactician', desc_id: 'Power +3.5 dengan gaya main Kejar objektif', desc_en: '+3.5 extra Power when using Objective Control tactical stance' },
  { perkId: 'AGGRO_BOOST', tag: 'Tempo Coach', desc_id: 'Power +3.5 dengan gaya main Agresif sejak awal', desc_en: '+3.5 extra Power when using Early Snowball tactical stance' },
  { perkId: 'SCALE_BOOST', tag: 'Late Specialist', desc_id: 'Power +3.5 dengan gaya main Kuat di akhir', desc_en: '+3.5 extra Power when using Late Scaling tactical stance' }
];

function retirementChance(age: number): number {
  if (age < 27) return 0;
  if (age === 27) return 0.15;
  if (age === 28) return 0.35;
  if (age === 29) return 0.65;
  if (age === 30) return 0.85;
  return 1.0; // age >= 31 guaranteed retirement
}

function evolveSinglePlayer(p: Player, isUserSquad: boolean, rng: () => number): { oldOvr: number; newOvr: number; retired: boolean; note: string } {
  initPlayerDyn(p);
  const attrs = p.attrs!;
  const oldOvr = calcRoleOvr(attrs, p.role);
  // Off-season share of the yearly development budget, at the age the season was played
  const devGain = offSeasonDevelopment(p);
  const age = (p.age ?? 20) + 1;
  p.age = age;
  if (p.contract) {
    p.contract.seasonsLeft = Math.max(0, p.contract.seasonsLeft - 1);
  }

  let note = '';

  if (age <= 24) {
    // Growth comes from the development model (in-season training + this off-season share)
    note = devGain >= 3
      ? L('Berkembang pesat', '🚀 Wonderkid Surge!')
      : age <= 20
        ? L('📈 Fase Perkembangan Cepat', '📈 Fast Growth Phase')
        : L('⭐ Masa Prime Peak', '⭐ Prime Peak Years');
  } else if (age <= 26) {
    // Veteran (25-26): mechanics -1 to -2, macro & clutch hold or +1
    attrs.mechanics = +clamp(attrs.mechanics - (1 + rng()), 45, 99).toFixed(1);
    attrs.macro = +clamp(attrs.macro + (rng() < 0.65 ? 1 : 0), 45, 99).toFixed(1);
    attrs.clutch = +clamp(attrs.clutch + (rng() < 0.6 ? 1 : 0), 45, 99).toFixed(1);
    note = L('🧠 Veteran (Makro Tajam, Refleks Turun)', '🧠 Veteran (Sharp Macro, Reflexes Dip)');
  } else {
    // Twilight (27+): mechanics & teamfight drop -2 to -4
    attrs.mechanics = +clamp(attrs.mechanics - (2 + rng() * 2), 45, 99).toFixed(1);
    attrs.teamfight = +clamp(attrs.teamfight - (2 + rng() * 2), 45, 99).toFixed(1);
    attrs.consistency = +clamp(attrs.consistency - rng() * 1.5, 45, 99).toFixed(1);
    note = L('⏳ Fase Senja Karier', '⏳ Twilight Decline');
  }

  const newOvr = calcRoleOvr(attrs, p.role);
  p.rating = Math.round(newOvr);
  p.stamina = 95;
  p.fatigue = 5;
  p.sharpness = 58;
  p.trainBonus = 0;
  p.gamesPlayed = 0;
  p.seasonRatings = [];
  p.formHistory = [];

  const retired = rng() < retirementChance(age);
  return { oldOvr, newOvr, retired, note };
}

function spawnOffSeasonNewgens(nextSeason: number, existingCanons: Set<string>, rng: () => number): {
  newgens: Player[];
  wonderkids: OffSeasonReport['wonderkids'];
} {
  const count = 15 + Math.floor(rng() * 6); // 15..20 newgens per off-season
  const foreignCount = 2 + Math.floor(rng() * 2); // 2..3 PH/MY youth prospects
  const hasGenerational = rng() < 0.05; // 5% Generational Wonderkid!
  const newgens: Player[] = [];
  const wonderkids: OffSeasonReport['wonderkids'] = [];

  for (let i = 0; i < count; i++) {
    const isForeign = i >= count - foreignCount;
    const nat: Nationality = isForeign ? (rng() < 0.6 ? 'PH' : 'MY') : 'ID';
    const isGenWk = hasGenerational && i === 0;
    const role = ROLES[Math.floor(rng() * ROLES.length)];
    const age = isGenWk ? 16 + Math.floor(rng() * 2) : 16 + Math.floor(rng() * 3); // 16..18

    // Unique realistic IGN
    let ign = '';
    for (let tries = 0; tries < 20; tries++) {
      const cand = isForeign
        ? `${PH_MY_NEWGEN_IGNS[Math.floor(rng() * PH_MY_NEWGEN_IGNS.length)]}${tries > 0 ? nextSeason : ''}`
        : `${ID_NEWGEN_PREFIX[Math.floor(rng() * ID_NEWGEN_PREFIX.length)]}${ID_NEWGEN_SUFFIX[Math.floor(rng() * ID_NEWGEN_SUFFIX.length)]}${tries > 2 ? nextSeason : ''}`;
      const c = canonicalPlayer(cand);
      if (!existingCanons.has(c)) {
        ign = cand;
        existingCanons.add(c);
        break;
      }
    }
    if (!ign) ign = `Youth${nextSeason}_${i + 1}`;

    const ovr = isGenWk ? 74 + Math.floor(rng() * 5) : 65 + Math.floor(rng() * 9); // 74-78 gen / 65-73 regular
    const pa = isGenWk ? 93 + Math.floor(rng() * 5) : Math.min(91, ovr + 10 + Math.floor(rng() * 13)); // 93-97 gen
    const targetMdl = MDL_CLUBS[Math.floor(rng() * MDL_CLUBS.length)];
    const style: TacticalStyle = role === 'JGL' ? 'AGGRO' : role === 'GOLD' ? 'SCALE' : role === 'ROAM' ? 'OBJ' : 'BALANCED';

    const p: Player = {
      id: `NG_S${nextSeason}_${canonicalPlayer(ign)}_${role}`,
      canon: canonicalPlayer(ign),
      ign,
      fullName: ign,
      name: ign,
      baseName: ign,
      nationality: nat,
      age,
      role,
      secondaryRoles: [],
      orgId: isForeign ? `IMP_YOUTH_${nat}` : targetMdl.id,
      clubId: isForeign ? `IMP_YOUTH_${nat}` : targetMdl.id,
      orgName: isForeign ? `${nat} Youth Academy` : targetMdl.name,
      orgShort: isForeign ? `${nat}-Y` : targetMdl.short,
      orgColor: isForeign ? '#3b82f6' : targetMdl.color,
      season: nextSeason,
      era: 'MODERN',
      tier: isForeign ? 'IMPORT' : 'MDL',
      rating: ovr,
      potential: pa,
      cost: Math.max(3, Math.min(10, Math.round((ovr - 64) / 3))),
      style,
      trait: isGenWk ? '🌟 Generational Wonderkid' : pa >= 89 ? '💎 Elite Youth Prospect' : `S${nextSeason} Academy Newgen`,
      isNewgen: true,
      isWonderkid: isGenWk || pa >= 90,
      signatureHeroes: []
    };
    p.attrs = generatePlayerAttrs(p);
    p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
    const bio = generatePlayerBio(p);
    p.ambition = bio.ambition;
    p.loyalty = bio.loyalty;
    p.contract = bio.contract;
    p.salary = Math.round(p.contract.wageMonthlyIDR / 1_000_000);
    p.contractEnd = nextSeason + p.contract.seasonsLeft;
    initPlayerDyn(p);

    newgens.push(p);
    if (p.isWonderkid) {
      wonderkids.push({
        name: p.baseName,
        role: p.role,
        age: p.age!,
        ovr: p.rating,
        potential: p.potential!,
        clubName: p.orgName,
        nationality: nat
      });
    }
  }

  return { newgens, wonderkids };
}

export function runOffSeasonEvolution(): OffSeasonReport {
  const rng = STATE.rng;
  const fromSeason = STATE.seasonNum || 18;
  const toSeason = fromSeason + 1;
  // The market opens: the first team is complete again
  recallAll();
  const userIds = new Set(STATE.roster.filter((p): p is Player => p !== null).map((p) => p.id));
  const userGrowth: OffSeasonReport['userGrowth'] = [];
  const retired: OffSeasonReport['retired'] = [];
  const newCoaches: Coach[] = [];
  const behindTheBench: Player[] = [];

  // Ensure worldPlayers has all user roster players synced
  const worldMap = new Map<string, Player>();
  STATE.worldPlayers.forEach((p) => worldMap.set(p.id, p));
  STATE.roster.forEach((p) => {
    if (p) worldMap.set(p.id, p);
  });

  const survivors: Player[] = [];
  const retiredIds = new Set<string>();

  for (const p of worldMap.values()) {
    const isUser = userIds.has(p.id);
    const res = evolveSinglePlayer(p, isUser, rng);
    if (isUser) {
      userGrowth.push({
        name: p.baseName,
        role: p.role,
        oldOvr: res.oldOvr,
        newOvr: res.newOvr,
        age: p.age ?? 21,
        note: res.retired ? L('Pensiun di akhir musim', '🎖️ Retiring this off-season!') : res.note
      });
    }
    if (res.retired) {
      retiredIds.add(p.id);
      const becameCoach = res.oldOvr >= 80 && rng() < 0.6;
      retired.push({
        name: p.baseName,
        age: p.age ?? 28,
        oldOvr: res.oldOvr,
        club: p.orgName,
        becameCoach
      });
      if (!becameCoach) behindTheBench.push(p);
      // Some retired players are on the staff list already: they start there, not as a second person
      if (becameCoach && !staffInfo(realStaffId(p.baseName))) {
        const perk = COACH_PERK_POOL[Math.floor(rng() * COACH_PERK_POOL.length)];
        const newCoach: Coach = {
          id: `c_ret_${p.canon}_s${toSeason}`,
          name: `Coach ${p.baseName}`,
          team: `${p.orgShort} Legend (S${fromSeason})`,
          tag: perk.tag,
          perkId: perk.perkId,
          desc_id: perk.desc_id,
          desc_en: perk.desc_en
        };
        newCoaches.push(newCoach);
        STATE.coachesPool.push(newCoach);
      }
    } else {
      survivors.push(p);
    }
  }

  // Spawn 15-20 new 16-18 y.o. Academy Newgens
  const existingCanons = new Set(survivors.map((p) => p.canon));
  const { newgens, wonderkids } = spawnOffSeasonNewgens(toSeason, existingCanons, rng);
  STATE.worldPlayers = [...survivors, ...newgens];

  // Retired players leave; a squad below six gets help from the MDL, first for a lane without a natural player
  STATE.roster.filter((p): p is Player => p !== null && retiredIds.has(p.id)).forEach((p) => removeFromSquad(p.id));
  while (squadCount() < 6) {
    const depth = (r: Role): number => STATE.roster.filter((p) => p?.role === r).length;
    const neededRole = [...ROLES].sort((x, y) => depth(x) - depth(y))[0];
    const acadCand = STATE.worldPlayers
      .filter((p) => p.tier === 'MDL' && slotOf(p.id) < 0)
      .sort((x, y) => (x.role === neededRole ? 100 : 0) + x.rating < (y.role === neededRole ? 100 : 0) + y.rating ? 1 : -1)[0];
    if (!acadCand) break;
    acadCand.clubId = STATE.config.franchiseId;
    acadCand.orgId = STATE.config.franchiseId;
    acadCand.orgName = STATE.config.teamName;
    acadCand.tier = 'MPL';
    addToSquad(acadCand);
    if (acadCand.contract) {
      acadCand.contract.squadRole = slotOf(acadCand.id) < LANES ? 'STARTER' : 'SUB';
      acadCand.contract.seasonsLeft = Math.max(1, acadCand.contract.seasonsLeft);
    }
  }
  STATE.seasonNum = toSeason;
  // Same date, counted in the new season (negative: before its pre-season). Its fixtures come at launch
  STATE.calDay = Math.min(-1, convertDay(fromSeason, STATE.calDay, toSeason));
  STATE.schedule = [];
  runStaffTurnover(behindTheBench);

  const report: OffSeasonReport = {
    fromSeason,
    toSeason,
    userGrowth,
    retired,
    newCoaches,
    newgensCount: newgens.length,
    wonderkids
  };
  STATE.lastOffSeasonReport = report;
  return report;
}
