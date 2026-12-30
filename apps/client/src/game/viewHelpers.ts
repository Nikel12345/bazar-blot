import {
  LAST_TRICK_POINTS,
  TRICKS_PER_DEAL,
  cardPoints,
  naturalIndex,
  teamOf,
  type BidValue,
  type Call,
  type Card,
  type PlayerView,
  type Seat,
  type Strain,
  type Suit,
  type Trick,
} from '@blot/engine';
import type { Messages } from '../i18n/locales';
import { callLabel } from './labels';
import type { TrickHold } from './game';

export type Position = 'bottom' | 'left' | 'top' | 'right';

/** Места по часовой стрелке: вы внизу, дальше слева, партнёр сверху, справа. */
export const POSITION: Record<Seat, Position> = { 0: 'bottom', 1: 'left', 2: 'top', 3: 'right' };

/** Взятка, которую сейчас показываем на столе, и её номер. */
export function displayedTrick(view: PlayerView, hold: TrickHold | null): { trick: Trick | null; index: number } {
  if (hold) return { trick: view.tricks[hold.index] ?? null, index: hold.index };
  const index = view.tricks.length - 1;
  const trick = view.tricks[index];
  if (!trick || trick.winner !== null) return { trick: null, index };
  return { trick, index };
}

export function lastCallOf(calls: readonly Call[], seat: Seat): Call | null {
  for (let i = calls.length - 1; i >= 0; i--) if (calls[i].seat === seat) return calls[i];
  return null;
}

/** Порядок мастей в руке чередует цвета: ♠ ♦ ♣ ♥; внутри масти 7-8-9-10-В-Д-К-Т, и в козырной тоже. */
const SUIT_ORDER: Suit[] = ['S', 'D', 'C', 'H'];

export function sortHand(hand: readonly Card[]): Card[] {
  return [...hand].sort(
    (a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || naturalIndex(a.rank) - naturalIndex(b.rank),
  );
}

/** Взятки, которые уже убраны со стола (та, что ещё лежит в центре, не считается). */
function collectedTricks(view: PlayerView, hold: TrickHold | null): Trick[] {
  return view.tricks.filter((trick, i) => trick.winner !== null && i !== hold?.index);
}

/** Очки взятки; за последнюю добавляется 10. */
export function trickPoints(trick: Trick, index: number, strain: Strain): number {
  const cards = trick.cards.reduce((sum, p) => sum + cardPoints(p.card, strain), 0);
  return cards + (index === TRICKS_PER_DEAL - 1 ? LAST_TRICK_POINTS : 0);
}

/** Последняя убранная взятка и её очки — для панели «Последняя». */
export function lastTrick(view: PlayerView, hold: TrickHold | null): { trick: Trick; points: number } | null {
  if (!view.contract) return null;
  const done = collectedTricks(view, hold);
  if (done.length === 0) return null;
  const trick = done[done.length - 1];
  return { trick, points: trickPoints(trick, view.tricks.indexOf(trick), view.contract.strain) };
}

/** Очки, взятые командами в этой раздаче (по убранным взяткам). */
export function dealPoints(view: PlayerView, hold: TrickHold | null): [number, number] {
  const points: [number, number] = [0, 0];
  if (!view.contract) return points;
  for (const trick of collectedTricks(view, hold)) {
    points[teamOf(trick.winner!)] += trickPoints(trick, view.tricks.indexOf(trick), view.contract.strain);
  }
  return points;
}

export interface Bubble {
  text: string;
  tone: 'normal' | 'alert' | 'muted';
  /** Заявка: масть и число рисуются крупнее, масть — своим цветом. */
  bid?: { value: BidValue; strain: Strain };
}

/** Реплика игрока над его местом: заявка в торге, объявление комбинации, блот. */
export function seatBubble(
  m: Messages,
  view: PlayerView,
  seat: Seat,
  trick: Trick | null,
  trickIndex: number,
): Bubble | null {
  if (view.phase === 'bidding') {
    const call = lastCallOf(view.bidding.calls, seat);
    if (!call) return null;
    const text = callLabel(m, call);
    if (call.type === 'bid') return { text, tone: 'normal', bid: call };
    return { text, tone: call.type === 'pass' ? 'muted' : 'alert' };
  }
  const played = trick?.cards.find((p) => p.seat === seat);
  if (played?.announce) return { text: m.announce[played.announce], tone: 'alert' };
  if (trickIndex === 0) {
    const announcement = view.announcements.find((a) => a.seat === seat);
    if (announcement) return { text: m.combos.names[announcement.kind], tone: 'normal' };
  }
  return null;
}
