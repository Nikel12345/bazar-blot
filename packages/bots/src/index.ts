import type { Action, PlayerView } from '@blot/engine';
import { chooseCall } from './bidding';
import { chooseCard } from './play';
import { OPPONENT_RULES, type CloneRules } from './rules';

export * from './rules';
export { chooseCall } from './bidding';
export { chooseCard } from './play';

/**
 * Ход бота по тому, что видит игрок на этом месте. В торге контр и реконтр бот
 * обдумывает только в свой ход. null — сейчас боту делать нечего.
 */
export function chooseAction(view: PlayerView, rules: CloneRules = OPPONENT_RULES): Action | null {
  if (view.phase === 'bidding') return chooseCall(view, rules);
  if (view.phase === 'playing' && view.turn === view.seat) {
    // Комбинацию бот объявляет всегда, как боты на сайте.
    if (view.legalActions.some((a) => a.type === 'declare')) return { type: 'declare', seat: view.seat, declare: true };
    const card = chooseCard(view, rules);
    return card ? { type: 'play', seat: view.seat, card } : null;
  }
  return null;
}
