import type { ComplaintKind, InboxCategory, InboxMessage, StaffRole } from '../types';
import { STATE } from '../core/state';
import { INBOX_TOPICS, type SenderId } from '../data/text/inbox';
import { today } from './payments';
import { pushInboxMessage } from './lockerRoom';
import { countEvents, fillSlots, pickText, remember, type Facts, type Slots } from './narrative';

/** How long a topic counts as "again" for the same person. */
const AGAIN_DAYS = 21;
/** Rematches are weeks apart, so derby letters remember the whole season. */
const SEASON_LONG = new Set(['board_derby_win', 'board_derby_loss', 'board_warning']);

const ROLE_LABEL: Record<SenderId, string> = {
  board: 'Ketua manajemen',
  assistant: 'Asisten pelatih',
  analyst: 'Analis performa',
  physio: 'Fisioterapis',
  scout: 'Pemandu bakat',
  pr: 'Humas tim',
  player: 'Pemain',
  league: 'Sekretariat liga',
  finance: 'Manajer keuangan',
  facility: 'Pengelola fasilitas'
};

const STAFF_OF: Partial<Record<SenderId, StaffRole>> = { assistant: 'ASSISTANT', analyst: 'ANALYST', physio: 'PHYSIO', scout: 'SCOUT' };

function senderLabel(id: SenderId, slots: Slots): string {
  if (id === 'player') return slots.pemain ? `${slots.pemain}, pemain` : ROLE_LABEL.player;
  const role = STAFF_OF[id];
  const person = role ? STATE.clubStaff?.members.find((m) => m.role === role) : undefined;
  return person ? `${person.name}, ${ROLE_LABEL[id].toLowerCase()}` : ROLE_LABEL[id];
}

export interface LetterInput {
  category: Exclude<InboxCategory, 'ALL'>;
  urgent?: boolean;
  /** Person or club this is about; repeats about the same key change the tone. */
  key?: string;
  facts?: Facts;
  slots?: Slots;
  /** Numbers and effects, shown under the message. */
  chips?: (string | false | null | undefined)[];
  /** Appended below the letter: lists such as awards or patch changes. */
  details?: string[];
  dealId?: string;
  loanPlayerId?: string;
  futurePlayerId?: string;
  squadQuestionId?: string;
  rumourId?: string;
  staffRole?: StaffRole;
  staffContracts?: boolean;
  staffBidId?: string;
  staffPage?: boolean;
  staffNotesId?: string;
  reportOppId?: string;
  dataHub?: boolean;
  scoutIds?: string[];
  offerPlayerId?: string;
  stop?: boolean;
  /** Holds the day until the coach has dealt with it; `key` must be the player's id. */
  complaint?: ComplaintKind;
  contractIds?: string[];
  titleEn: string;
  bodyEn: string;
}

export function sendLetter(topic: string, input: LetterInput): InboxMessage {
  const def = INBOX_TOPICS[topic];
  if (!def) throw new Error(`Unknown letter topic "${topic}"`);
  const key = input.key ?? '';
  // Club names carry a season suffix in the data; nobody says it out loud
  const slots = Object.fromEntries(Object.entries(input.slots ?? {}).map(([k, v]) => [k, v.replace(/ \(S\d+\)$/, '')]));
  const facts: Facts = { ...input.facts, again: countEvents(`letter:${topic}`, key, SEASON_LONG.has(topic) ? 99 : AGAIN_DAYS) };
  const line = pickText(
    def.lines.map((item, i) => ({ id: `in.${topic}.${i}`, when: item.when, item })),
    facts
  );
  remember(`letter:${topic}`, key);
  const chips = (input.chips ?? []).filter((c): c is string => Boolean(c));
  const body = fillSlots(line?.item.body ?? '', slots);
  return pushInboxMessage({
    category: input.category,
    urgent: input.urgent,
    dealId: input.dealId,
    loanPlayerId: input.loanPlayerId,
    futurePlayerId: input.futurePlayerId,
    squadQuestionId: input.squadQuestionId,
    rumourId: input.rumourId,
    staffRole: input.staffRole,
    staffContracts: input.staffContracts,
    staffBidId: input.staffBidId,
    staffPage: input.staffPage,
    staffNotesId: input.staffNotesId,
    reportOppId: input.reportOppId,
    dataHub: input.dataHub,
    scoutIds: input.scoutIds,
    offerPlayerId: input.offerPlayerId,
    stop: input.stop,
    complaint: input.complaint ? { playerId: key, kind: input.complaint, on: today() } : undefined,
    contractIds: input.contractIds,
    from: senderLabel(def.sender, slots),
    chips: chips.length ? chips : undefined,
    titleId: fillSlots(line?.item.title ?? input.titleEn, slots),
    titleEn: input.titleEn,
    bodyId: input.details?.length ? `${body}\n\n${input.details.join('\n')}` : body,
    bodyEn: input.bodyEn
  });
}
