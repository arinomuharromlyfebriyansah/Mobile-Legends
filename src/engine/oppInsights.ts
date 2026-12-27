import type { Role, Team } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroById, getHeroByName, getHeroMetaScore } from '../data/heroes';
import { ROLES } from '../data/rosters';
import { optLabel } from '../data/tactics';
import { clubRecord, type ClubRecord } from './gameLog';
import { counterOption } from './gameplanAdvice';
import { knownSignatures, laneRead, reportStage } from './oppScout';
import { getMatchStarters } from './playerPerformance';
import { calcUserTeamStats } from './team';

/** What an analyst would say about the record of an opponent: one conclusion per sentence, the most useful one first. */

export interface Insight {
  text: string;
  /** good: something we can use. bad: something to be careful about. */
  tone: 'good' | 'bad' | 'info';
  weight: number;
}

const rate = (x: { g: number; w: number }): number => (x.g ? x.w / x.g : 0);
const PHASE: Record<string, [string, string]> = { early: ['Fase awal', 'Their early game'], mid: ['Fase tengah', 'Their mid game'], late: ['Fase akhir', 'Their late game'], lord: ['Permainan Lord', 'Their Lord play'] };
const plain = (s: string): string => s.replace(/[^\p{L}\p{N}\s\-/().,&+]/gu, '').trim();

/** Our lead per lane as far as we can tell, best first. */
export function laneLeads(opp: Team): { role: Role; lead: number }[] {
  const mine = calcUserTeamStats().roleRatings;
  return ROLES.map((role) => ({ role, lead: (mine[role] ?? 0) - laneRead(opp, role) })).sort((a, b) => b.lead - a.lead);
}

export function oppInsights(opp: Team, rec: ClubRecord = clubRecord(opp.id)): Insight[] {
  const out: Insight[] = [];
  const add = (tone: Insight['tone'], weight: number, id: string, en: string): number => out.push({ tone, weight, text: L(id, en) });
  const stage = reportStage(opp);
  const full = stage === 'FULL' || stage === 'FINAL';
  const n = rec.games.length;

  if (rec.short.g >= 2 && rec.long.g >= 2) {
    const gap = rate(rec.short) - rate(rec.long);
    const long = `${rec.long.w}/${rec.long.g}`;
    const short = `${rec.short.w}/${rec.short.g}`;
    if (gap >= 0.3) add('good', 6 + gap * 5, `Mereka ${rate(rec.long) < 0.4 ? 'sering kalah' : 'jauh lebih jarang menang'} kalau game berjalan ${rec.split} menit atau lebih (menang ${long}). Main sabar dan bawa game ke fase akhir.`, `They ${rate(rec.long) < 0.4 ? 'often lose' : 'win far fewer'} games of ${rec.split} minutes or more (won ${long}). Be patient and take them late.`);
    else if (gap <= -0.3) add('good', 6 - gap * 5, `Mereka ${rate(rec.short) < 0.4 ? 'lemah' : 'jauh lebih jarang menang'} di game cepat (menang ${short} di bawah ${rec.split} menit). Tekan sejak awal sebelum mereka siap.`, `They ${rate(rec.short) < 0.4 ? 'are weak in' : 'win far fewer'} quick games (won ${short} under ${rec.split} minutes). Press before they are ready.`);
  }
  if (n >= 3) {
    if (rec.turtles >= 0.6) add('bad', 4 + (rec.turtles - 0.5) * 8, `Mereka mengambil ${Math.round(rec.turtles * 100)}% Turtle. Datang lebih dulu ke area Turtle, atau tukar dengan menara.`, `They take ${Math.round(rec.turtles * 100)}% of the Turtles. Get there first, or trade for a turret.`);
    else if (rec.turtles <= 0.4) add('good', 4 + (0.5 - rec.turtles) * 8, `Mereka hanya mengambil ${Math.round(rec.turtles * 100)}% Turtle. Turtle bisa jadi modal awal kita.`, `They take only ${Math.round(rec.turtles * 100)}% of the Turtles. We can build a lead there.`);
    if (rec.lords >= 0.65) add('bad', 3.5 + (rec.lords - 0.5) * 8, `Penguasaan Lord mereka ${Math.round(rec.lords * 100)}%. Pasang penglihatan di sekitar Lord sebelum ia muncul.`, `They take ${Math.round(rec.lords * 100)}% of the Lords. Get vision around the pit before it spawns.`);
    const last = rec.games.slice(-5);
    const won = last.filter((x) => x.teams[x.winner] === opp.id).length;
    if (last.length === 5 && won >= 4) add('bad', 4.5, `Mereka sedang bagus: menang ${won} dari 5 game terakhir.`, `They are in form: ${won} of the last 5 games won.`);
    else if (last.length === 5 && won <= 1) add('good', 4, `Mereka sedang turun: menang ${won} dari 5 game terakhir.`, `They are struggling: ${won} of the last 5 games won.`);
  }
  if (full) {
    const hero = rec.picks.filter((x) => x.g >= 3 && rate(x) >= 0.65).sort((a, b) => b.w - a.w)[0];
    const name = hero && getHeroById(hero.heroId)?.name;
    if (hero && name) add('bad', 5 + rate(hero) * 1.6, `${name} membawa mereka menang ${hero.w} dari ${hero.g} game. Layak di-ban.`, `${name} won them ${hero.w} of ${hero.g} games. Worth a ban.`);
    rec.habits
      .filter((h) => h.of >= 4 && h.g / h.of >= 0.6 && h.cat !== 'lord')
      .sort((a, b) => b.g / b.of - a.g / a.of)
      .slice(0, 1)
      .forEach((h) => {
        const to = counterOption(h.cat as 'early', h.id);
        const what = plain(optLabel(h.cat, h.id));
        add('good', 5 + (h.g / h.of) * 2, `${PHASE[h.cat][0]} mereka hampir selalu ${what} (${h.g} dari ${h.of} game).${to ? ` Jawabannya ${plain(optLabel(h.cat, to))}.` : ''}`, `${PHASE[h.cat][1]} is nearly always ${what} (${h.g} of ${h.of} games).${to ? ` Answer with ${plain(optLabel(h.cat, to))}.` : ''}`);
      });
  }
  const leads = laneLeads(opp);
  const best = leads[0];
  const worst = leads[leads.length - 1];
  const man = (r: Role): string => getMatchStarters(opp)[ROLES.indexOf(r)]?.baseName ?? opp.short;
  if (best.lead >= 1) add('good', 3 + Math.min(3, best.lead * 0.25), `Peluang terbaik ada di lane ${best.role}: pemain kita di sana tampak lebih kuat daripada ${man(best.role)}.`, `Our best chance is ${best.role}: our man there looks stronger than ${man(best.role)}.`);
  if (worst.lead <= -1.5) add('bad', 3 + Math.min(3, -worst.lead * 0.25), `Hati-hati di lane ${worst.role}. ${man(worst.role)} tampak lebih kuat daripada pemain kita.`, `Careful in ${worst.role}: ${man(worst.role)} looks stronger than our man.`);
  if (!n) add('info', 9, 'Belum ada laga liga mereka yang tercatat, jadi laporan ini baru berisi susunan pemain dan gaya main.', 'None of their league games are on record yet, so this report only covers their line-up and style.');
  return out.sort((a, b) => b.weight - a.weight);
}

export interface BanTip {
  heroId: string;
  name: string;
  /** Whose hero it is, if we know. */
  owner: string;
  role: Role;
  g: number;
  w: number;
  tier: string;
}

/** Heroes worth a ban, from their games and the favourites we know of; never from what we have not seen. */
export function banTips(opp: Team, rec: ClubRecord = clubRecord(opp.id), top = 5): BanTip[] {
  const list = new Map<string, BanTip & { score: number }>();
  const strength = (id: string): { tier: string; score: number } => {
    const h = getHeroById(id);
    if (!h) return { tier: '', score: 0 };
    const tier = getEffectiveMetaTier(h, STATE.currentPatch);
    return { tier, score: getHeroMetaScore(tier) };
  };
  const row = (id: string, role: Role): (BanTip & { score: number }) | null => {
    const h = getHeroById(id);
    if (!h) return null;
    let r = list.get(id);
    if (!r) {
      const m = strength(id);
      r = { heroId: id, name: h.name, owner: '', role, g: 0, w: 0, tier: m.tier, score: m.score * 1.5 };
      list.set(id, r);
    }
    return r;
  };
  rec.picks.forEach((p) => {
    const r = row(p.heroId, p.role);
    if (!r) return;
    r.g = p.g;
    r.w = p.w;
    r.score += p.g * 0.8 + p.w * 1.2;
  });
  getMatchStarters(opp).forEach((p, i) => {
    if (!p) return;
    knownSignatures(p).heroes.forEach((n) => {
      const r = row(getHeroByName(n)?.id ?? '', ROLES[i]);
      if (!r) return;
      r.owner = p.baseName;
      r.role = ROLES[i];
      r.score += 4;
    });
  });
  return [...list.values()]
    .filter((x) => x.owner || x.g >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, top);
}
