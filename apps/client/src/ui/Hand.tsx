import { useRef, useState, type CSSProperties } from 'react';
import { cardId, type Action, type Card, type PlayerView } from '@blot/engine';
import { HUMAN, type TrickHold } from '../game/useLocalGame';
import { sortHand } from '../game/viewHelpers';
import { CardView } from './CardView';

interface HandProps {
  view: PlayerView;
  hold: TrickHold | null;
  act: (action: Action) => void;
}

/**
 * Рука игрока крупным веером внизу. На телефоне первое касание поднимает карту, второе — играет её.
 * Мышью карта играется сразу по клику. В ваш ход карты, которыми ходить нельзя, серые;
 * пока вы решаете, объявлять ли комбинацию, затемнена вся рука.
 */
export function Hand({ view, hold, act }: HandProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const pointerType = useRef<string>('mouse');
  const cards = sortHand(view.hand, view.contract?.strain ?? null);
  const myTurn = view.phase === 'playing' && view.turn === HUMAN && !hold;
  const deciding = myTurn && view.legalActions.some((a) => a.type === 'declare');
  const canPlay = myTurn && !deciding;
  const legal = new Set(view.legalActions.flatMap((a) => (a.type === 'play' ? [cardId(a.card)] : [])));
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
          deciding || (canPlay && !legal.has(id)) ? 'disabled' : '',
          activeSelection === id ? 'selected' : '',
        ].join(' ');
        return (
          <button
            key={id}
            className="hand-card"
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
