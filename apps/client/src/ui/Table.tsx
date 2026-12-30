import { useState, type CSSProperties } from 'react';
import { cardId, type Card, type Contract, type PlayerView, type Seat, type Trick } from '@blot/engine';
import { TURN_TIME } from '@blot/protocol';
import { bidValueLabel, isRed, strainLabel } from '../game/labels';
import { HUMAN, type TrickHold } from '../game/game';
import { POSITION, seatBubble } from '../game/viewHelpers';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { CardView } from './CardView';

/** Аватар: у остальных — первая буква имени, у вас — силуэт. */
export function Avatar({ seat, name }: { seat: Seat; name: string }) {
  return (
    <div className={`avatar seat-${seat}`}>
      {seat === HUMAN ? (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="15" r="7.5" />
          <path d="M5.5 37c1.6-8.6 7.4-13 14.5-13s12.9 4.4 14.5 13z" />
        </svg>
      ) : (
        name[0]
      )}
    </div>
  );
}

/** Полоска времени на ход под табличкой; тает до нуля к моменту deadline. */
function TurnTimer({ deadline }: { deadline: number }) {
  const [left] = useState(() => Math.max(0, deadline - Date.now()));
  const style = { '--left': `${left}ms`, '--from': Math.min(1, left / TURN_TIME) } as CSSProperties;
  return <div className="turn-timer" style={style} />;
}

/** Овальный стол: деревянный борт, сукно, тиснёная надпись BLOT в центре (на всех языках одна). */
export function TableFelt() {
  return (
    <div className="rail">
      <div className="felt">
        <div className="emblem" aria-hidden="true">
          <span className="suits">♠&#xFE0E; ♥&#xFE0E;</span>
          <span className="word">BLOT</span>
          <span className="suits">♦&#xFE0E; ♣&#xFE0E;</span>
        </div>
      </div>
    </div>
  );
}

/** Масть и число заказа, со значком контра или реконтра: «♠ 10 К». */
export function ContractMark({ contract }: { contract: Contract }) {
  const { m } = useI18n();
  const red = contract.strain === 'H' || contract.strain === 'D';
  const doubling = contract.recontra ? 'recontra' : contract.contra ? 'contra' : null;
  return (
    <>
      <span className={`mark-strain ${red ? 'red' : ''}`}>{strainLabel(m, contract.strain)}</span>
      <span className="mark-value">{contract.value === 'capot' ? m.bids.capot : contract.value}</span>
      {doubling && <span className="mark-doubling">{m.doublingMark[doubling]}</span>}
    </>
  );
}

interface SeatPanelProps {
  view: PlayerView;
  seat: Seat;
  name: string;
  offline: boolean;
  turnDeadline: number | null;
  trick: Trick | null;
  trickIndex: number;
}

/**
 * Место игрока: аватар, табличка с именем, реплика. Чей ход — у того пульсирует аватар
 * и светится табличка. У заказавшего — значок заказа, в торге у первого игрока — «1».
 */
export function SeatPanel({ view, seat, name, offline, turnDeadline, trick, trickIndex }: SeatPanelProps) {
  const { m } = useI18n();
  const position = POSITION[seat];
  const active = view.turn === seat && (view.phase === 'bidding' || view.phase === 'playing');
  const bubble = seatBubble(m, view, seat, trick, trickIndex);
  const contract = view.contract?.declarer === seat ? view.contract : null;

  return (
    <div className={`seat ${position} ${active ? 'active' : ''} ${offline ? 'offline' : ''}`}>
      <div className="avatar-wrap">
        <Avatar seat={seat} name={name} />
        {view.phase === 'bidding' && seat === view.firstPlayer && (
          <span className="first-badge" title={m.hud.firstPlayer}>
            1
          </span>
        )}
      </div>
      <div className="plate">
        <span className="plate-name">{name}</span>
        {offline && <span className="plate-status">{m.online.offline}</span>}
        {active && turnDeadline !== null && <TurnTimer key={turnDeadline} deadline={turnDeadline} />}
      </div>
      {contract && (
        <div className="contract-badge">
          <ContractMark contract={contract} />
        </div>
      )}
      {bubble && (
        <div key={bubble.text} className={`bubble ${bubble.tone}`}>
          {bubble.bid ? (
            <span className="bubble-bid">
              <span className={`mark-strain ${bubble.bid.strain !== 'NT' && isRed(bubble.bid.strain) ? 'red' : ''}`}>
                {strainLabel(m, bubble.bid.strain)}
              </span>{' '}
              {bidValueLabel(m, bubble.bid.value)}
            </span>
          ) : (
            bubble.text
          )}
        </div>
      )}
    </div>
  );
}

interface TrickAreaProps {
  trick: Trick | null;
  hold: TrickHold | null;
}

/** Центр стола: карты взятки крестом, каждая со стороны того, кто её положил; потом они уезжают к взявшему. */
export function TrickArea({ trick, hold }: TrickAreaProps) {
  const collecting = hold?.stage === 'collect' && trick?.winner != null;
  const classes = ['trick'];
  if (collecting) classes.push('collect', `collect-${POSITION[trick!.winner!]}`);
  return (
    <div className={classes.join(' ')}>
      {trick?.cards.map((played, i) => (
        <div
          key={cardId(played.card)}
          className={`slot ${POSITION[played.seat]} ${hold && trick.winner === played.seat ? 'won' : ''}`}
          style={{ zIndex: i + 1 }}
        >
          <CardView card={played.card} />
        </div>
      ))}
    </div>
  );
}

interface ComboRevealProps {
  view: PlayerView;
  names: readonly string[];
  hold: TrickHold | null;
  trick: Trick | null;
  trickIndex: number;
}

/** После первой взятки засчитанные комбинации на миг открываются веером у их владельцев. */
export function ComboReveal({ view, names, hold, trick, trickIndex }: ComboRevealProps) {
  const { m } = useI18n();
  const shown = view.shownCombos;
  const visible = hold?.index === 0 || (trickIndex === 1 && (trick?.cards.length ?? 0) === 0);
  if (!shown || shown.length === 0 || !visible) return null;

  const bySeat = new Map<Seat, Card[]>();
  for (const { seat, combo } of shown) {
    const cards = bySeat.get(seat) ?? [];
    for (const card of combo.cards) if (!cards.some((c) => cardId(c) === cardId(card))) cards.push(card);
    bySeat.set(seat, cards);
  }
  return (
    <>
      {[...bySeat].map(([seat, cards]) => (
        <div
          key={seat}
          className={`reveal ${POSITION[seat]}`}
          style={{ '--n': cards.length } as CSSProperties}
          aria-label={format(m.hud.revealAria, { seat: names[seat] })}
        >
          {cards.map((card, i) => (
            <div key={cardId(card)} className="reveal-card" style={{ '--i': i } as CSSProperties}>
              <CardView card={card} />
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
