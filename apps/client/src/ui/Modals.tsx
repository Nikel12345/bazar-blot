import type { DealResult, Pair, Team } from '@blot/engine';
import { bidLabel, doublingSuffix } from '../game/labels';
import { format, formatNodes } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';
import { LOCALES, LOCALE_CODES } from '../i18n/locales';

interface DealResultModalProps {
  result: DealResult;
  scores: Pair;
  nextLabel: string;
  onNext: () => void;
}

/** Итог раздачи: из чего сложились очки и сколько балов записано. */
export function DealResultModal({ result, scores, nextLabel, onNext }: DealResultModalProps) {
  const { m } = useI18n();
  const { contract } = result;
  const rows: Array<[string, Pair]> = [
    [m.dealResult.cardPoints, result.cardPoints],
    [m.dealResult.comboPoints, result.comboPoints],
    [m.dealResult.blotPoints, result.blotPoints],
    [m.dealResult.totalPoints, result.totalPoints],
  ];

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-label={m.dealResult.aria}>
        <h2>{m.dealResult.title}</h2>
        <div className="contract-line">
          {formatNodes(m.dealResult.contract, {
            bid: <b>{bidLabel(m, contract.value, contract.strain)}</b>,
            team: m.teams[contract.team],
            declarer: m.seats[contract.declarer],
          })}
          {doublingSuffix(m, contract.contra, contract.recontra)}
        </div>
        <div className={`verdict ${result.made ? 'made' : 'failed'}`}>
          {result.made ? m.dealResult.made : m.dealResult.failed}
          {result.multiplier > 1 && (
            <span className="muted-dark"> · {format(m.dealResult.multiplier, { n: result.multiplier })}</span>
          )}
        </div>
        {result.capotTeam !== null && (
          <div className="verdict capot">{format(m.dealResult.capot, { team: m.teams[result.capotTeam] })}</div>
        )}
        <table className="result-table">
          <thead>
            <tr>
              <th />
              <th className="we">{m.teams[0]}</th>
              <th className="they">{m.teams[1]}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, pair]) => (
              <tr key={label}>
                <td>{label}</td>
                <td>{pair[0]}</td>
                <td>{pair[1]}</td>
              </tr>
            ))}
            <tr className="total">
              <td>{m.dealResult.recorded}</td>
              <td>+{result.score[0]}</td>
              <td>+{result.score[1]}</td>
            </tr>
            <tr>
              <td>{m.dealResult.overall}</td>
              <td>{scores[0]}</td>
              <td>{scores[1]}</td>
            </tr>
          </tbody>
        </table>
        <button className="btn-primary" onClick={onNext} autoFocus>
          {nextLabel}
        </button>
      </div>
    </div>
  );
}

interface MatchOverModalProps {
  winner: Team;
  scores: Pair;
  onNewGame: () => void;
}

export function MatchOverModal({ winner, scores, onNewGame }: MatchOverModalProps) {
  const { m } = useI18n();
  const won = winner === 0;
  return (
    <div className="overlay">
      <div className="modal center-text" role="dialog" aria-label={m.matchOver.aria}>
        <div className="trophy">{won ? '🏆' : '🃏'}</div>
        <h2>{won ? m.matchOver.won : m.matchOver.lost}</h2>
        <div className="final-score">
          <span className="we">{m.teams[0]} {scores[0]}</span> : <span className="they">{scores[1]} {m.teams[1]}</span>
        </div>
        <button className="btn-primary" onClick={onNewGame} autoFocus>
          {m.menu.newGame}
        </button>
      </div>
    </div>
  );
}

interface MenuProps {
  onNewGame: () => void;
  onCloneSettings: () => void;
  onClose: () => void;
}

/** Меню. Выбор языка показывается, когда в игре больше одного языка. */
export function Menu({ onNewGame, onCloneSettings, onClose }: MenuProps) {
  const { m, locale, setLocale } = useI18n();
  return (
    <div className="menu-backdrop" onClick={onClose}>
      <div className="menu" onClick={(e) => e.stopPropagation()}>
        <button onClick={onNewGame}>{m.menu.newGame}</button>
        <button onClick={onCloneSettings}>{m.clone.title}</button>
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
