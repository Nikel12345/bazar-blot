import type { CSSProperties } from 'react';
import type { Card } from '@blot/engine';
import { SUIT_SYMBOL, isRed } from '../game/labels';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';

interface CardViewProps {
  card: Card;
  className?: string;
}

/** Лицевая сторона карты: достоинство и масть в углу, крупная масть внизу справа. */
export function CardView({ card, className = '' }: CardViewProps) {
  const { m } = useI18n();
  const color = isRed(card.suit) ? 'red' : 'black';
  const rank = m.ranks[card.rank];
  const suit = SUIT_SYMBOL[card.suit];
  return (
    <div className={`card ${color} ${className}`} aria-label={format(m.card, { rank, suit: m.suits[card.suit] })}>
      <span className="corner">
        <span className="rank">{rank}</span>
        <span className="suit">{suit}</span>
      </span>
      <span className="pip">{suit}</span>
    </div>
  );
}

export function CardBack({ style }: { style?: CSSProperties }) {
  return <div className="card-back" style={style} />;
}
