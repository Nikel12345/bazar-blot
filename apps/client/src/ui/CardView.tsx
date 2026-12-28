import type { Card } from '@blot/engine';
import { cardImage } from '../game/cardImages';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';

interface CardViewProps {
  card: Card;
  className?: string;
}

/** Лицевая сторона карты: классический рисунок, буквы латиницей на всех языках (J Q K A). */
export function CardView({ card, className = '' }: CardViewProps) {
  const { m } = useI18n();
  const label = format(m.card, { rank: card.rank, suit: m.suits[card.suit] });
  return (
    <div className={`card ${className}`} role="img" aria-label={label}>
      <img src={cardImage(card)} alt="" draggable={false} />
    </div>
  );
}
