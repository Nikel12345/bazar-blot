import type { BidValue, Call, Strain, Suit } from '@blot/engine';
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

/** «♠ 9», «БК 10», «♥ Капут». */
export function bidLabel(m: Messages, value: BidValue, strain: Strain): string {
  return `${strainLabel(m, strain)} ${bidValueLabel(m, value)}`;
}

export function callLabel(m: Messages, call: Call): string {
  return call.type === 'bid' ? bidLabel(m, call.value, call.strain) : m.calls[call.type];
}
