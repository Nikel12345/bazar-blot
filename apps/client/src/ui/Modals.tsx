import type { DealResult, Pair, PlayerView, Team } from '@blot/engine';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { LOCALES, LOCALE_CODES } from '../i18n/locales';

interface RoundResultProps {
  result: DealResult;
  view: PlayerView;
  onContinue: () => void;
}

/**
 * «Итоги раунда» на столе: по колонке на команду — набранные очки, ставка, комбинации, блот —
 * и итог. Закрывается сам; нажатие закрывает сразу.
 */
export function RoundResult({ result, view, onContinue }: RoundResultProps) {
  const { m } = useI18n();
  const leading: Team | null = result.score[0] === result.score[1] ? null : result.score[0] > result.score[1] ? 0 : 1;
  return (
    <div className="round-result" role="dialog" aria-label={m.round.title} onClick={onContinue}>
      <h2>{m.round.title}</h2>
      <div className="round-cols">
        {([0, 1] as const).map((team) => (
          <div key={team} className="round-col">
            <h3>{team === 0 ? m.round.us : m.round.them}</h3>
            <RoundLines result={result} view={view} team={team} />
          </div>
        ))}
      </div>
      <div className="round-foot">
        {([0, 1] as const).map((team) => (
          <div key={team} className={`round-total ${team === leading ? 'leading' : ''}`}>
            <span>{m.round.total}</span>
            <b>{result.score[team]}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function RoundLines({ result, view, team }: { result: DealResult; view: PlayerView; team: Team }) {
  const { m } = useI18n();
  if (!result.made && team === result.contract.team) {
    return <div className="round-line muted">{m.round.failed}</div>;
  }
  const lines = result.lines[team];
  const rows: Array<[string, number]> = [[m.round.cards, lines.cards]];
  if (lines.contract > 0) rows.push([m.round.contract, lines.contract]);
  // Засчитанные комбинации идут той команде, которой записаны их балы (с контром или при провале — победителю).
  if (lines.combos > 0) {
    for (const { combo } of view.shownCombos ?? []) rows.push([m.combos.names[combo.kind], combo.points / 10]);
  }
  if (lines.blot > 0) rows.push([m.round.blot, lines.blot]);
  return (
    <>
      {rows.map(([label, value], i) => (
        <div key={i} className="round-line">
          <span>{label}</span>
          <b>+{value}</b>
        </div>
      ))}
    </>
  );
}

interface MatchOverModalProps {
  winner: Team;
  scores: Pair;
  /** Сетевая игра: выигрыш (+) или проигрыш (−) в фишках. */
  chips?: number | null;
  onNewGame: () => void;
}

export function MatchOverModal({ winner, scores, chips, onNewGame }: MatchOverModalProps) {
  const { m } = useI18n();
  const won = winner === 0;
  return (
    <div className="overlay">
      <div className={`match-over ${won ? 'won' : 'lost'}`} role="dialog" aria-label={m.matchOver.aria}>
        <div className="trophy">{won ? '🏆' : '🃏'}</div>
        <h2>{won ? m.matchOver.won : m.matchOver.lost}</h2>
        <div className="final-score">
          <span>
            {m.teams[0]} <b>{scores[0]}</b>
          </span>
          <span>
            <b>{scores[1]}</b> {m.teams[1]}
          </span>
        </div>
        {chips != null && (
          <div className={`match-chips ${chips > 0 ? 'won' : chips < 0 ? 'lost' : ''}`}>
            {chips > 0 ? format(m.money.won, { n: chips }) : chips < 0 ? format(m.money.lost, { n: -chips }) : m.money.even}
          </div>
        )}
        <button className="btn-primary" onClick={onNewGame} autoFocus>
          {m.menu.newGame}
        </button>
      </div>
    </div>
  );
}

interface MenuProps {
  target: number;
  dealNumber: number;
  /** Пункты «Новая игра» и «Настройка клона» есть только в игре с ботами. */
  onNewGame?: () => void;
  onCloneSettings?: () => void;
  onMainMenu: () => void;
  onClose: () => void;
}

/** Меню. Выбор языка показывается, когда в игре больше одного языка. */
export function Menu({ target, dealNumber, onNewGame, onCloneSettings, onMainMenu, onClose }: MenuProps) {
  const { m, locale, setLocale } = useI18n();
  return (
    <div className="menu-backdrop" onClick={onClose}>
      <div className="menu" onClick={(e) => e.stopPropagation()}>
        <div className="menu-caption">{format(m.menu.match, { target, n: dealNumber })}</div>
        {onNewGame && <button onClick={onNewGame}>{m.menu.newGame}</button>}
        {onCloneSettings && <button onClick={onCloneSettings}>{m.clone.title}</button>}
        <button onClick={onMainMenu}>{m.menu.mainMenu}</button>
        {LOCALE_CODES.length > 1 && (
          <div className="menu-langs" role="group" aria-label={m.menu.language}>
            <span className="menu-langs-title">{m.menu.language}</span>
            {LOCALE_CODES.map((code) => (
              <button
                key={code}
                lang={code}
                className={code === locale ? 'chosen' : ''}
                aria-pressed={code === locale}
                onClick={() => setLocale(code)}
              >
                {LOCALES[code].languageName}
              </button>
            ))}
          </div>
        )}
        <button onClick={onClose}>{m.menu.close}</button>
      </div>
    </div>
  );
}
