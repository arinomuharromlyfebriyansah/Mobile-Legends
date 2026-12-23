import type { FacilityType, StaffMember, StaffRole } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ensureClubFinances, fmtJt } from '../engine/financeEngine';
import {
  ensureClubStaff,
  FACILITIES,
  FACILITY_UPGRADE_DAYS,
  facilityLabel,
  facilityUpgradeCostJt,
  hireStaff,
  releaseStaff,
  seasonStaffAndFacilityCostJt,
  STAFF_MAX,
  STAFF_ROLES,
  staffAbilityCap,
  staffMatchPrepBonus,
  staffMoraleBaseShift,
  staffRecoveryBonus,
  staffRoleLabel,
  staffScoutSlots,
  staffScoutingRate,
  staffDevelopmentBonus,
  staffBurnoutRiskMult,
  startFacilityUpgrade
} from '../engine/staff';
import { statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { icon } from './icons';

let staffFeedback = '';
let staffBindingsReady = false;

export function initStaffBindings(): void {
  if (staffBindingsReady) return;
  staffBindingsReady = true;
  registerActions({
    'staff-hire': (el) => {
      const id = el.dataset.staffId;
      if (!id) return;
      const res = hireStaff(id);
      staffFeedback = res.ok ? L('Staf baru resmi bergabung.', 'New staff member signed.') : res.reason ?? '';
      requestRender();
    },
    'staff-release': (el) => {
      const id = el.dataset.staffId;
      if (!id) return;
      releaseStaff(id);
      staffFeedback = L('Staf dilepas (kompensasi 3 bulan gaji).', 'Staff released (3 months severance).');
      requestRender();
    },
    'facility-upgrade': (el) => {
      const f = el.dataset.facility as FacilityType | undefined;
      if (!f) return;
      const res = startFacilityUpgrade(f);
      staffFeedback = res.ok ? L(`Pembangunan dimulai (${FACILITY_UPGRADE_DAYS} hari).`, `Construction started (${FACILITY_UPGRADE_DAYS} days).`) : res.reason ?? '';
      requestRender();
    }
  });
}

function abilityTone(a: number): 'win' | 'info' | 'warn' | 'loss' {
  if (a >= 16) return 'win';
  if (a >= 12) return 'info';
  if (a >= 8) return 'warn';
  return 'loss';
}

function roleEffect(role: StaffRole): string {
  const pct = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`;
  switch (role) {
    case 'ASSISTANT':
      return L(`Perkembangan pemain ${pct(staffDevelopmentBonus())} (bersama fasilitas latihan)`, `Player development ${pct(staffDevelopmentBonus())} (with training facility)`);
    case 'ANALYST':
      return L(`Persiapan match +${staffMatchPrepBonus()} scouting lawan`, `Match prep +${staffMatchPrepBonus()} opponent scouting`);
    case 'SCOUT':
      return L(`${staffScoutSlots()} slot scout · kecepatan ×${staffScoutingRate().toFixed(2)}`, `${staffScoutSlots()} scout slots · speed ×${staffScoutingRate().toFixed(2)}`);
    case 'PHYSIO':
      return L(`Pemulihan stamina ${staffRecoveryBonus() >= 0 ? '+' : ''}${staffRecoveryBonus().toFixed(1)}/malam · risiko burnout ×${staffBurnoutRiskMult().toFixed(2)}`, `Stamina recovery ${staffRecoveryBonus() >= 0 ? '+' : ''}${staffRecoveryBonus().toFixed(1)}/night · burnout risk ×${staffBurnoutRiskMult().toFixed(2)}`);
    default:
      return L(`Morale dasar skuad ${staffMoraleBaseShift() >= 0 ? '+' : ''}${staffMoraleBaseShift().toFixed(1)}`, `Squad morale baseline ${staffMoraleBaseShift() >= 0 ? '+' : ''}${staffMoraleBaseShift().toFixed(1)}`);
  }
}

function memberRow(m: StaffMember, action: string): string {
  return `
    <div class="kv-row">
      <span class="kv-lbl"><span class="txt-bold">${m.name}</span> <span class="txt-muted num">· ${L('Kemampuan', 'Ability')} ${m.ability}/20 · ${fmtJt(m.wageJt)}/${L('bln', 'mo')}</span></span>
      <span class="kv-val">${action}</span>
    </div>
    ${statBar((m.ability / 20) * 100, abilityTone(m.ability), `${m.name} ${m.ability}/20`)}
  `;
}

export function renderStaffTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `<section class="page-panel">${renderTileEmpty(L('Staf & fasilitas tersedia di Mode Career.', 'Staff & facilities are available in Career Mode.'))}</section>`;
  }
  const st = ensureClubStaff();
  const fin = ensureClubFinances();
  const cap = staffAbilityCap();
  const costs = seasonStaffAndFacilityCostJt();

  const staffTiles = STAFF_ROLES.map((role) => {
    const members = st.members.filter((m) => m.role === role);
    const full = members.length >= STAFF_MAX[role];
    const cands = st.candidates.filter((c) => c.role === role);
    const body = `
      <p class="txt-sec">${roleEffect(role)}</p>
      <div class="kv-list">
        ${
          members.length
            ? members
                .map((m) =>
                  memberRow(
                    m,
                    `<button type="button" class="btn-sm" data-action="staff-release" data-staff-id="${m.id}" title="${L('Kompensasi 3 bulan gaji', '3 months severance')}">${L('Lepas', 'Release')}</button>`
                  )
                )
                .join('')
            : `<div class="kv-row"><span class="txt-loss">${L('Posisi kosong. Coach menanganinya sendiri (kemampuan setara 6).', 'Post empty — the manager covers it (ability ~6).')}</span></div>`
        }
      </div>
      <div class="lbl-sm">${L('Kandidat musim ini', 'Candidates this season')}</div>
      <div class="kv-list">
        ${
          cands.length
            ? cands
                .map((c) => {
                  const tooGood = c.ability > cap;
                  const reason = full ? L('Posisi penuh. Lepas staf lama lebih dulu', 'Post full — release current staff first') : tooGood ? L('Menolak: gengsi klub / reputasi manajer kurang', 'Declines: club prestige / manager reputation too low') : '';
                  const short = full ? L('Penuh', 'Full') : tooGood ? L('Menolak', 'Declines') : '';
                  return memberRow(
                    c,
                    `<button type="button" class="btn-sm" data-action="staff-hire" data-staff-id="${c.id}" ${reason ? `disabled title="${reason}" aria-label="${reason}"` : ''}>${reason ? `${icon('lock', 11)} ${short}` : L('Rekrut', 'Hire')}</button>`
                  );
                })
                .join('')
            : `<div class="txt-muted">${L('Tidak ada kandidat tersisa musim ini.', 'No candidates left this season.')}</div>`
        }
      </div>
    `;
    return renderTile({ title: `${staffRoleLabel(role)} (${members.length}/${STAFF_MAX[role]})`, body, size: 'm', iconName: 'users' });
  }).join('');

  const facilityRows = FACILITIES.map((f) => {
    const lvl = st.facilities[f];
    const building = st.upgrade?.facility === f;
    const cost = facilityUpgradeCostJt(f);
    const blocked = lvl >= 5 ? L('Level maksimum', 'Max level') : st.upgrade ? L('Pembangunan lain berjalan', 'Another build in progress') : fin.transferBudgetJt < cost ? L('Anggaran kurang', 'Not enough budget') : '';
    return `
      <div class="kv-row">
        <span class="kv-lbl"><span class="txt-bold">${facilityLabel(f)}</span> <span class="txt-muted num">· Lv ${lvl}/5</span>${building ? ` <span class="tag gold">${L(`Dibangun · ${st.upgrade!.daysLeft} hari`, `Building · ${st.upgrade!.daysLeft} days`)}</span>` : ''}</span>
        <span class="kv-val">${
          lvl >= 5 || building
            ? ''
            : `<button type="button" class="btn-sm" data-action="facility-upgrade" data-facility="${f}" ${blocked ? `disabled title="${blocked}"` : ''}>${L('Upgrade', 'Upgrade')} · ${fmtJt(cost)}</button>`
        }</span>
      </div>
      ${statBar((lvl / 5) * 100, lvl >= 4 ? 'win' : lvl >= 3 ? 'info' : 'warn', `${facilityLabel(f)} ${lvl}/5`)}
    `;
  }).join('');

  const facilityTile = renderTile({
    title: L('Fasilitas Klub', 'Club Facilities'),
    iconName: 'building',
    size: 'l',
    body: `
      <p class="txt-sec">${L(
        `Latihan → perkembangan pemain · Pemulihan → stamina & burnout · Analitik → scouting & persiapan match. Upgrade memakai anggaran transfer dan butuh ${FACILITY_UPGRADE_DAYS} hari (1 hari bursa off-season = 7 hari).`,
        `Training → player development · Recovery → stamina & burnout · Analytics → scouting & match prep. Upgrades use the transfer budget and take ${FACILITY_UPGRADE_DAYS} days (1 off-season window day = 7 days).`
      )}</p>
      <div class="kv-list">${facilityRows}</div>
    `
  });

  const summaryTile = renderTile({
    title: L('Ringkasan Biaya', 'Cost Summary'),
    iconName: 'wallet',
    size: 'm',
    body: `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-lbl">${L('Gaji staf per musim', 'Staff wages per season')}</span><span class="kv-val num">${fmtJt(costs.staffJt)}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Perawatan fasilitas per musim', 'Facility upkeep per season')}</span><span class="kv-val num">${fmtJt(costs.facilityJt)}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Anggaran transfer', 'Transfer budget')}</span><span class="kv-val num">${fmtJt(fin.transferBudgetJt)}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Kemampuan staf maks. yang mau bergabung', 'Best staff ability willing to join')}</span><span class="kv-val num">${cap}/20</span></div>
      </div>
    `
  });

  return `
    <section class="page-panel staff-page">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Staf & Fasilitas', 'Staff & Facilities')}</h1>
          <div class="page-subtitle">${L('Staf rata-rata (kemampuan 10) dan fasilitas Lv 3 = efek netral. Investasi di atas itu memberi keunggulan.', 'Average staff (ability 10) and Lv 3 facilities = neutral. Investing above that gives an edge.')}</div>
        </div>
      </div>
      ${staffFeedback ? `<div class="match-callout callout-warn mb-10">${staffFeedback}</div>` : ''}
      <div class="tile-grid">
        ${summaryTile}
        ${facilityTile}
        ${staffTiles}
      </div>
    </section>
  `;
}
