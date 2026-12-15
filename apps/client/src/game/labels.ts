import type { BidValue, Call, Combination, Strain, Suit } from '@blot/engine';
import { format } from '../i18n/format';
import type { Messages } from '../i18n/locales';

/** ︎ просит показывать масть текстом, а не цветным эмодзи (iOS, Android). */
const TEXT = '︎';

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: `♠${TEXT}`,
  H: `♥${TEXT}`,
  D: `♦${TEXT}`,
  C: `♣${TEXT}`,
};

export function isRed(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function strainLabel(m: Messages, strain: Strain): string {
  return strain === 'NT' ? m.bids.noTrump : SUIT_SYMBOL[strain];
}

export function bidValueLabel(m: Messages, value: BidValue): string {
  return value === 'capot' ? m.bids.capot : String(value);
}

export function bidLabel(m: Messages, value: BidValue, strain: Strain): string {
  return `${bidValueLabel(m, value)} ${strainLabel(m, strain)}`;
}

export function callLabel(m: Messages, call: Call): string {
  return call.type === 'bid' ? bidLabel(m, call.value, call.strain) : m.calls[call.type];
}

/** Пометка «· контр» / «· реконтр» после заказа, или пустая строка. */
export function doublingSuffix(m: Messages, contra: boolean, recontra: boolean): string {
  if (recontra) return ` · ${m.doubling.recontra}`;
  if (contra) return ` · ${m.doubling.contra}`;
  return '';
}

export function comboLabel(m: Messages, combo: Combination): string {
  if (combo.kind === 'kare') return format(m.combos.kare, { ranks: m.ranksPlural[combo.top] });
  const first = combo.cards[0];
  const last = combo.cards[combo.cards.length - 1];
  return format(m.combos.sequence, {
    name: m.combos.names[combo.kind],
    suit: SUIT_SYMBOL[combo.suit!],
    from: m.ranks[first.rank],
    to: m.ranks[last.rank],
  });
}
