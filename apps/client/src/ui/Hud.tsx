import type { Card, MatchState, PlayerView } from '@blot/engine';
import { SUIT_SYMBOL, bidLabel, isRed } from '../game/labels';
import type { TrickHold } from '../game/useLocalGame';
import { POSITION, dealPoints, lastTrick } from '../game/viewHelpers';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { ContractMark } from './Table';

interface ScoreboardProps {
  match: MatchState;
  view: PlayerView;
  hold: TrickHold | null;
}

/**
 * Справа вверху: счёт матча «Мы / Они», под ним очки этой раздачи (растут по мере взяток),
 * ниже — плашка заказа.
 */
export function Scoreboard({ match, view, hold }: ScoreboardProps) {
  const { m } = useI18n();
  const contract = view.contract;
  const points = dealPoints(view, hold);
  return (
    <div className="hud-right">
      <div className="scoreboard">
        <div className="score-row" aria-label={format(m.hud.scoreAria, { we: match.scores[0], they: match.scores[1] })}>
          <div className="score-cell">
            <span className="score-label">{m.teams[0]}</span>
            <span className="score-value">{match.scores[0]}</span>
          </div>
          <div className="score-cell">
            <span className="score-label">{m.teams[1]}</span>
            <span className="score-value">{match.scores[1]}</span>
          </div>
        </div>
        {contract && (
          <div className="deal-row" aria-label={format(m.hud.dealPointsAria, { we: points[0], they: points[1] })}>
            <span>{points[0]}</span>
            <span>{points[1]}</span>
          </div>
        )}
      </div>
      {contract && (
        <div
          className="contract-pill"
          aria-label={format(m.hud.contractAria, { bid: bidLabel(m, contract.value, contract.strain), team: m.teams[contract.team] })}
        >
          <span className="pill-team">{m.teams[contract.team]}</span>
          <ContractMark contract={contract} />
        </div>
      )}
    </div>
  );
}

/** Маленькая карта: достоинство сверху, масть под ним. */
function MiniCard({ card, className = '' }: { card: Card; className?: string }) {
  const { m } = useI18n();
  return (
    <div className={`mini-card ${isRed(card.suit) ? 'red' : ''} ${className}`}>
      <span className="mini-rank">{m.ranks[card.rank]}</span>
      <span className="mini-suit">{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

/** Панель «Последняя»: карты последней убранной взятки крестом, взявшая подсвечена, и очки взятки. */
export function LastTrick({ view, hold }: { view: PlayerView; hold: TrickHold | null }) {
  const { m } = useI18n();
  const last = lastTrick(view, hold);
  if (!last || view.phase === 'bidding') return null;
  return (
    <div className="last-trick">
      <div className="last-head">
        <span>{m.hud.lastTrick}</span>
        <span className="last-points">+{last.points}</span>
      </div>
      <div className="last-cards">
        {last.trick.cards.map((played) => (
          <MiniCard
            key={`${played.card.rank}${played.card.suit}`}
            card={played.card}
            className={`${POSITION[played.seat]} ${played.seat === last.trick.winner ? 'winner' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}
