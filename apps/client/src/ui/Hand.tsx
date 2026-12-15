import { useRef, useState, type CSSProperties } from 'react';
import { cardId, isTrump, type Action, type Card, type PlayerView } from '@blot/engine';
import { HUMAN, type TrickHold } from '../game/useLocalGame';
import { sortHand } from '../game/viewHelpers';
import { CardView } from './CardView';

interface HandProps {
  view: PlayerView;
  hold: TrickHold | null;
  act: (action: Action) => void;
}

/**
 * Рука игрока веером. На телефоне первое касание поднимает карту, второе — играет её.
 * Мышью карта играется сразу по клику. Карты, которыми ходить нельзя, затемнены.
 */
export function Hand({ view, hold, act }: HandProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const pointerType = useRef<string>('mouse');
  const strain = view.contract?.strain ?? null;
  const cards = sortHand(view.hand, strain);
  const canPlay = view.phase === 'playing' && view.turn === HUMAN && !hold;
  const legal = new Set(
    view.legalActions.flatMap((a) => (a.type === 'play' ? [cardId(a.card)] : [])),
  );
  const activeSelection = canPlay && selected !== null && legal.has(selected) ? selected : null;

  const onCard = (card: Card) => {
    const id = cardId(card);
    if (!canPlay || !legal.has(id)) return;
    if (pointerType.current === 'mouse' || activeSelection === id) {
      setSelected(null);
      act({ type: 'play', seat: HUMAN, card });
    } else {
      setSelected(id);
    }
  };

  const style = { '--n': cards.length } as CSSProperties;
  return (
    <div className={`hand ${canPlay ? 'my-turn' : ''}`} style={style}>
      {cards.map((card, i) => {
        const id = cardId(card);
        const classes = [
          canPlay && legal.has(id) ? 'playable' : '',
          canPlay && !legal.has(id) ? 'disabled' : '',
          activeSelection === id ? 'selected' : '',
          strain && isTrump(card, strain) ? 'trump' : '',
        ].join(' ');
        return (
          <button
            key={id}
            className={`hand-card ${activeSelection === id ? 'is-selected' : ''}`}
            style={{ '--i': i } as CSSProperties}
            onPointerDown={(e) => (pointerType.current = e.pointerType)}
            onClick={() => onCard(card)}
          >
            <CardView card={card} className={classes} />
          </button>
        );
      })}
    </div>
  );
}
