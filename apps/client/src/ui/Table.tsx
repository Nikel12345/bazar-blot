import type { CSSProperties } from 'react';
import { teamOf, type PlayerView, type Seat, type Trick } from '@blot/engine';
import { comboLabel } from '../game/labels';
import { HUMAN, type TrickHold } from '../game/useLocalGame';
import { POSITION, seatBubble } from '../game/viewHelpers';
import { useI18n } from '../i18n/I18nProvider';
import { CardBack, CardView } from './CardView';

/** Аватар: у ботов — первая буква имени, у вас — силуэт. */
function Avatar({ seat, active }: { seat: Seat; active: boolean }) {
  const { m } = useI18n();
  const team = teamOf(seat) === teamOf(HUMAN) ? 'we' : 'they';
  return (
    <div className={`avatar seat-${seat} team-${team} ${active ? 'active' : ''}`}>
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

interface SeatPanelProps {
  view: PlayerView;
  seat: Seat;
  trick: Trick | null;
  trickIndex: number;
}

/** Место игрока: аватар, табличка с именем, отметка сдающего, подсветка хода, реплика и рубашки карт. */
export function SeatPanel({ view, seat, trick, trickIndex }: SeatPanelProps) {
  const { m } = useI18n();
  const position = POSITION[seat];
  const active = view.turn === seat && (view.phase === 'bidding' || view.phase === 'playing');
  const bubble = seatBubble(m, view, seat, trick, trickIndex);
  const team = teamOf(seat) === teamOf(HUMAN) ? 'we' : 'they';
  const backs = seat === HUMAN ? 0 : view.handSizes[seat];

  return (
    <div className={`seat ${position}`}>
      <div className="avatar-wrap">
        <Avatar seat={seat} active={active} />
        {seat === view.dealer && (
          <span className="dealer-chip" title={m.table.dealer}>
            {m.table.dealerChip}
          </span>
        )}
      </div>
      <div className={`plate team-${team} ${active ? 'active' : ''}`}>
        <span className="plate-name">{m.seats[seat]}</span>
        {seat !== HUMAN && <span className="plate-role">{team === 'we' ? m.table.partner : m.table.opponent}</span>}
      </div>
      {seat !== HUMAN && (
        <div className={`backs ${position === 'top' ? 'row' : 'col'}`} style={{ '--n': backs } as CSSProperties}>
          {Array.from({ length: backs }, (_, i) => (
            <CardBack key={i} style={{ '--i': i } as CSSProperties} />
          ))}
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
  /** Ваш ход: на месте вашей карты пунктиром отмечено, куда она ляжет. */
  myTurn: boolean;
}

/** Центр стола: карты текущей взятки, каждая со стороны того, кто её положил. */
export function TrickArea({ trick, hold, myTurn }: TrickAreaProps) {
  const { m } = useI18n();
  const collecting = hold?.stage === 'collect' && trick?.winner != null;
  const classes = ['trick'];
  if (collecting) classes.push('collect', `collect-${POSITION[trick!.winner!]}`);
  return (
    <div className={classes.join(' ')}>
      {trick?.cards.map((played) => (
        <div
          key={`${played.card.rank}${played.card.suit}`}
          className={`slot ${POSITION[played.seat]} ${hold && trick.winner === played.seat ? 'won' : ''}`}
        >
          <CardView card={played.card} />
        </div>
      ))}
      {myTurn && (
        <div className="slot bottom">
          <div className="turn-spot">{m.table.yourTurn}</div>
        </div>
      )}
    </div>
  );
}

/** На второй взятке показываем засчитанные комбинации. */
export function CombosBanner({ view, trickIndex }: { view: PlayerView; trickIndex: number }) {
  const { m } = useI18n();
  const shown = view.shownCombos;
  if (!shown || shown.length === 0 || trickIndex !== 1) return null;
  return (
    <div className="combos">
      {shown.map(({ seat, combo }, i) => (
        <div key={i}>
          <b>{m.seats[seat]}:</b> {comboLabel(m, combo)} <span className="combo-points">+{combo.points}</span>
        </div>
      ))}
    </div>
  );
}
