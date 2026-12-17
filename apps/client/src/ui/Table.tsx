import type { CSSProperties } from 'react';
import { cardId, type Card, type Contract, type PlayerView, type Seat, type Trick } from '@blot/engine';
import { strainLabel } from '../game/labels';
import { HUMAN, type TrickHold } from '../game/useLocalGame';
import { POSITION, seatBubble } from '../game/viewHelpers';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { CardView } from './CardView';

/** Аватар: у ботов — первая буква имени, у вас — силуэт. */
function Avatar({ seat }: { seat: Seat }) {
  const { m } = useI18n();
  return (
    <div className={`avatar seat-${seat}`}>
      {seat === HUMAN ? (
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="15" r="7.5" />
          <path d="M5.5 37c1.6-8.6 7.4-13 14.5-13s12.9 4.4 14.5 13z" />
        </svg>
      ) : (
        m.seats[seat][0]
      )}
    </div>
  );
}

/** Овальный стол: деревянный борт, сукно, тиснёная эмблема в центре. */
export function TableFelt() {
  const { m } = useI18n();
  return (
    <div className="rail">
      <div className="felt">
        <div className="emblem" aria-hidden="true">
          <span className="suits">♠&#xFE0E; ♥&#xFE0E;</span>
          <span className="word">{m.app.emblem}</span>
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
  trick: Trick | null;
  trickIndex: number;
}

/**
 * Место игрока: аватар, табличка с именем, реплика. Чей ход — у того пульсирует аватар
 * и светится табличка. У заказавшего — значок заказа, в торге у первого игрока — «1».
 */
export function SeatPanel({ view, seat, trick, trickIndex }: SeatPanelProps) {
  const { m } = useI18n();
  const position = POSITION[seat];
  const active = view.turn === seat && (view.phase === 'bidding' || view.phase === 'playing');
  const bubble = seatBubble(m, view, seat, trick, trickIndex);
  const contract = view.contract?.declarer === seat ? view.contract : null;

  return (
    <div className={`seat ${position} ${active ? 'active' : ''}`}>
      <div className="avatar-wrap">
        <Avatar seat={seat} />
        {view.phase === 'bidding' && seat === view.firstPlayer && (
          <span className="first-badge" title={m.hud.firstPlayer}>
            1
          </span>
        )}
      </div>
      <div className="plate">
        <span className="plate-name">{m.seats[seat]}</span>
      </div>
      {contract && (
        <div className="contract-badge">
          <ContractMark contract={contract} />
        </div>
      )}
      {bubble && (
        <div key={bubble.text} className={`bubble ${bubble.tone}`}>
          {bubble.text}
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
  hold: TrickHold | null;
  trick: Trick | null;
  trickIndex: number;
}

/** После первой взятки засчитанные комбинации на миг открываются веером у их владельцев. */
export function ComboReveal({ view, hold, trick, trickIndex }: ComboRevealProps) {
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
          aria-label={format(m.hud.revealAria, { seat: m.seats[seat] })}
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
