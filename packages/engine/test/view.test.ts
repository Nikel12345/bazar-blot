import { describe, expect, it } from 'vitest';
import { cardId, getPlayerView } from '../src';
import { DEAL_A, play, startPlay } from './helpers';

describe('что видит игрок', () => {
  it('только свои карты и число карт у остальных', () => {
    const deal = startPlay(DEAL_A, 'H', 3);
    const view = getPlayerView(deal, 0);
    expect(view.hand.map(cardId)).toEqual(DEAL_A[0].map(cardId));
    expect(view.handSizes).toEqual([8, 8, 8, 8]);
    expect(view).not.toHaveProperty('hands');
    expect(view).not.toHaveProperty('initialHands');
    expect(view).not.toHaveProperty('declarations');
  });

  it('комбинации объявляются на первой взятке и показываются после неё', () => {
    let deal = startPlay(DEAL_A, 'H', 3);
    expect(getPlayerView(deal, 0).announcements).toEqual([]);

    deal = play(deal, 0, 'AS');
    expect(getPlayerView(deal, 1).announcements).toEqual([{ seat: 0, kind: 'terz', points: 20 }]);
    expect(getPlayerView(deal, 1).shownCombos).toBeNull();

    deal = play(deal, 1, '10H');
    deal = play(deal, 2, '7S');
    deal = play(deal, 3, '7C');
    const view = getPlayerView(deal, 0);
    expect(view.announcements.map((a) => a.kind)).toEqual(['terz', 'hundred', 'terz', 'terz']);
    expect(view.declarationsWinnerTeam).toBe(1);
    expect(view.shownCombos?.map((s) => `${s.seat}:${s.combo.kind}`)).toEqual(['1:hundred', '3:terz', '3:terz']);
  });
});
