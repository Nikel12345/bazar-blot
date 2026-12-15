import { cardPower, teamOf, type Call, type Card, type PlayerView, type Seat, type Strain, type Suit, type Trick } from '@blot/engine';
import type { Messages } from '../i18n/locales';
import { callLabel } from './labels';
import type { TrickHold } from './useLocalGame';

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

/** Порядок мастей в руке чередует цвета: ♠ ♥ ♣ ♦; внутри масти — от старшей к младшей. */
const SUIT_ORDER: Suit[] = ['S', 'H', 'C', 'D'];

export function sortHand(hand: readonly Card[], strain: Strain | null): Card[] {
  const s = strain ?? 'NT';
  return [...hand].sort(
    (a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || cardPower(b, s) - cardPower(a, s),
  );
}

export function tricksByTeam(view: PlayerView): [number, number] {
  const counts: [number, number] = [0, 0];
  for (const trick of view.tricks) if (trick.winner !== null) counts[teamOf(trick.winner)]++;
  return counts;
}

export interface Bubble {
  text: string;
  tone: 'normal' | 'alert' | 'muted';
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
    const tone = call.type === 'pass' ? 'muted' : call.type === 'bid' ? 'normal' : 'alert';
    return { text: callLabel(m, call), tone };
  }
  if (!trick) return null;
  const played = trick.cards.find((p) => p.seat === seat);
  if (played?.announce) return { text: m.announce[played.announce], tone: 'alert' };
  if (trickIndex === 0) {
    const announcement = view.announcements.find((a) => a.seat === seat);
    if (announcement?.kind) return { text: m.combos.names[announcement.kind], tone: 'normal' };
  }
  return null;
}
