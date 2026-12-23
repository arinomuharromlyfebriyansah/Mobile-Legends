import type { Coach, Player, TeamSeason, WheelSlice } from '../types';
import { getTodaySeed, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { COACHES, TEAM_SEASON_POOL } from '../data/rosters';

export function drawWheel(slices: WheelSlice[], rotation: number): void {
  const canvas = document.getElementById('wheelCanvas') as HTMLCanvasElement | null;
  if (!canvas || !slices.length) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 6;
  ctx.clearRect(0, 0, size, size);

  const n = slices.length;
  const arc = (Math.PI * 2) / n;

  slices.forEach((sl, i) => {
    const start = rotation + i * arc;
    const end = start + arc;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = sl.color || (i % 2 === 0 ? '#1e3a8a' : '#0f766e');
    ctx.fill();
    ctx.strokeStyle = '#080c16';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + arc / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(sl.label, r - 12, 4);
    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#0b1224';
  ctx.fill();
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#00e5ff';
  ctx.font = '900 11px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MPL ID', cx, cy + 4);
}

export function buildCurrentWheelSlices(): void {
  if (STATE.draftStep < 6) {
    const eligible = TEAM_SEASON_POOL.filter((ts) => {
      if (STATE.config.era === 'MODERN' && ts.season < 6) return false;
      if (STATE.config.bannedOrg && ts.orgId === STATE.config.bannedOrg) return false;
      return true;
    });
    const picked: WheelSlice[] = [];
    const copy = [...eligible];
    for (let i = 0; i < 8 && copy.length > 0; i++) {
      const idx = Math.floor(STATE.rng() * copy.length);
      const item = copy.splice(idx, 1)[0];
      picked.push({ label: `${item.orgShort} S${item.season}`, color: item.color, data: item });
    }
    STATE.wheelSlices = picked;
  } else {
    const colors = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899', '#3b82f6', '#ef4444', '#14b8a6'];
    STATE.wheelSlices = COACHES.slice(0, 8).map((c, i) => ({
      label: c.name.replace('Coach ', ''),
      color: colors[i % colors.length],
      data: c
    }));
  }
}

export function spinWheel(): void {
  if (STATE.spinning || STATE.currentSpinResult || STATE.coachCandidates.length > 0) return;
  if (!STATE.wheelSlices.length) buildCurrentWheelSlices();

  STATE.spinning = true;
  const n = STATE.wheelSlices.length;
  const targetIdx = Math.floor(STATE.rng() * n);
  const arc = (Math.PI * 2) / n;

  const offset = (STATE.rng() - 0.5) * arc * 0.55;
  const desiredMod = (((-Math.PI / 2) - (targetIdx + 0.5) * arc + offset) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const currentMod = ((STATE.wheelAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let delta = desiredMod - currentMod;
  if (delta < 0) delta += Math.PI * 2;
  const totalSpin = delta + 5 * Math.PI * 2;

  const startAngle = STATE.wheelAngle;
  const startTime = performance.now();
  const duration = 1750;

  function anim(now: number): void {
    const p = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    STATE.wheelAngle = startAngle + totalSpin * eased;
    drawWheel(STATE.wheelSlices, STATE.wheelAngle);
    if (p < 1) {
      requestAnimationFrame(anim);
    } else {
      STATE.spinning = false;
      onWheelLanded(STATE.wheelSlices[targetIdx]);
    }
  }
  requestAnimationFrame(anim);
}

export function onWheelLanded(slice: WheelSlice): void {
  if (STATE.draftStep < 6) {
    STATE.currentSpinResult = slice.data as TeamSeason;
    STATE.selectedCandidate = null;
  } else {
    const primary = slice.data as Coach;
    const others = COACHES.filter((c) => c.id !== primary.id);
    const c2 = others.splice(Math.floor(STATE.rng() * others.length), 1)[0];
    const c3 = others.splice(Math.floor(STATE.rng() * others.length), 1)[0];
    STATE.coachCandidates = [primary, c2, c3];
  }
  requestRender();
}

export function useReroll(): void {
  if (STATE.rerolls <= 0 || STATE.spinning) return;
  STATE.rerolls--;
  STATE.currentSpinResult = null;
  STATE.selectedCandidate = null;
  STATE.coachCandidates = [];
  buildCurrentWheelSlices();
  requestRender();
  spinWheel();
}

export function isPlayerAlreadyOwned(p: Player): boolean {
  return STATE.roster.some((x) => x !== null && x.canon === p.canon);
}

export function getEffectivePlayerCost(p: Player, teamPlayers: Player[]): number {
  if (STATE.config.mode !== 'HARD') return 0;
  const slotsLeftAfterThis = 5 - STATE.draftStep;
  const maxAffordable = STATE.budget - slotsLeftAfterThis * 3;
  const avail = teamPlayers.filter((x) => !isPlayerAlreadyOwned(x));
  const pool = avail.length ? avail : teamPlayers;
  const minCostInTeam = Math.min(...pool.map((x) => x.cost));
  if (minCostInTeam > maxAffordable && p.cost === minCostInTeam) {
    return Math.max(1, maxAffordable);
  }
  return p.cost;
}

export function canAffordPlayer(p: Player, teamPlayers: Player[]): boolean {
  if (STATE.config.mode !== 'HARD') return true;
  const slotsLeftAfterThis = 5 - STATE.draftStep;
  const maxAffordable = STATE.budget - slotsLeftAfterThis * 3;
  return getEffectivePlayerCost(p, teamPlayers) <= maxAffordable;
}

export function selectCandidate(playerId: string): void {
  if (!STATE.currentSpinResult) return;
  const p = STATE.currentSpinResult.players.find((x) => x.id === playerId);
  if (!p) return;
  const avail = STATE.currentSpinResult.players.filter((x) => !isPlayerAlreadyOwned(x));
  if (avail.length > 0 && isPlayerAlreadyOwned(p)) return;
  if (!canAffordPlayer(p, STATE.currentSpinResult.players)) return;
  STATE.selectedCandidate = p;
  requestRender();
}

export function placeInSlot(slotIdx: number): void {
  if (!STATE.selectedCandidate || !STATE.currentSpinResult || STATE.roster[slotIdx] !== null) return;
  const p = STATE.selectedCandidate;
  const effCost = getEffectivePlayerCost(p, STATE.currentSpinResult.players);
  if (STATE.config.mode === 'HARD') STATE.budget -= effCost;
  STATE.roster[slotIdx] = { ...p, paidCost: effCost };
  STATE.draftStep++;
  STATE.currentSpinResult = null;
  STATE.selectedCandidate = null;
  buildCurrentWheelSlices();
  requestRender();
}

export function pickCoach(coachId: string): void {
  const c = STATE.coachCandidates.find((x) => x.id === coachId);
  if (!c) return;
  STATE.coach = c;
  STATE.draftStep = 7;
  STATE.coachCandidates = [];
  requestRender();
}

export function startDraft(): void {
  STATE.config.gameType = 'WHEEL_DRAFT';
  STATE.seasonNum = 18;
  let seed = '';
  if (STATE.config.seedMode === 'DAILY') seed = getTodaySeed();
  else if (STATE.config.seedMode === 'CUSTOM' && STATE.config.customSeed.trim()) {
    seed = STATE.config.customSeed.trim().toUpperCase();
  } else {
    seed = 'MPL-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  STATE.seed = seed;
  STATE.rng = hashSeed(seed);
  STATE.draftStep = 0;
  STATE.rerolls = 3;
  STATE.budget = 40;
  STATE.roster = [null, null, null, null, null, null];
  STATE.coach = null;
  STATE.wheelAngle = 0;
  STATE.currentSpinResult = null;
  STATE.selectedCandidate = null;
  STATE.coachCandidates = [];
  STATE.stance = 'BALANCED';
  STATE.focusRole = 'GOLD';
  STATE.screen = 'DRAFT';

  buildCurrentWheelSlices();
  requestRender();
}
