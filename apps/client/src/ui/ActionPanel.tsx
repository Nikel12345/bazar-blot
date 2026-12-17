import { useState } from 'react';
import { bidBalls, type Action, type BidValue, type PlayerView, type Strain } from '@blot/engine';
import { strainLabel } from '../game/labels';
import { HUMAN } from '../game/useLocalGame';
import { useI18n } from '../i18n/I18nProvider';

type BidAction = Extract<Action, { type: 'bid' }>;

/** Порядок мастей в панели заявки: ♣ ♥ ♠ ♦, затем без козыря. */
const PANEL_STRAINS: Strain[] = ['C', 'H', 'S', 'D', 'NT'];

interface Props {
  view: PlayerView;
  act: (action: Action) => void;
}

/**
 * Панель заявки в центре стола — только в ваш ход торга (и когда предлагается «добавить заказ»).
 * Масть текущей заявки выбрана заранее, число — наименьшее допустимое; «Ход» отправляет заявку.
 */
export function BidPanel({ view, act }: Props) {
  if (view.phase !== 'bidding' || view.turn !== HUMAN) return null;
  return <BidPanelBody key={view.bidding.calls.length} view={view} act={act} />;
}

function BidPanelBody({ view, act }: Props) {
  const { m } = useI18n();
  const bids = view.legalActions.filter((a): a is BidAction => a.type === 'bid');
  const numbers = [...new Set(bids.flatMap((b) => (typeof b.value === 'number' ? [b.value] : [])))].sort((a, b) => a - b);
  const capotAllowed = bids.some((b) => b.value === 'capot');
  const [strain, setStrain] = useState<Strain | null>(view.bidding.high?.strain ?? null);
  const [value, setValue] = useState<BidValue | null>(numbers[0] ?? (capotAllowed ? 'capot' : null));

  const index = typeof value === 'number' ? numbers.indexOf(value) : -1;
  const step = (delta: number) => {
    if (value === 'capot') setValue(delta < 0 ? (numbers[numbers.length - 1] ?? 'capot') : 'capot');
    else if (numbers[index + delta] !== undefined) setValue(numbers[index + delta]);
  };
  const submit = () => {
    if (strain && value !== null) act({ type: 'bid', seat: HUMAN, value, strain });
  };

  return (
    <div className="bid-panel" role="group">
      <div className="bid-strains">
        {PANEL_STRAINS.map((s) => (
          <button
            key={s}
            className={`strain ${s === 'H' || s === 'D' ? 'red' : ''} ${s === 'NT' ? 'nt' : ''} ${s === strain ? 'selected' : ''}`}
            title={s === 'NT' ? m.bids.noTrumpFull : undefined}
            aria-pressed={s === strain}
            onClick={() => setStrain(s)}
          >
            {strainLabel(m, s)}
          </button>
        ))}
      </div>
      <div className="bid-row">
        <button className="bid-step" aria-label={m.bidding.less} disabled={value === null || index === 0} onClick={() => step(-1)}>
          −
        </button>
        <div className="bid-value">{value === null ? '' : bidBalls(value)}</div>
        <button
          className="bid-step"
          aria-label={m.bidding.more}
          disabled={value === null || value === 'capot' || (index === numbers.length - 1 && !capotAllowed)}
          onClick={() => step(1)}
        >
          +
        </button>
        <button
          className={`bid-capot ${value === 'capot' ? 'selected' : ''}`}
          title={m.bids.capot}
          aria-pressed={value === 'capot'}
          disabled={!capotAllowed}
          onClick={() => setValue(value === 'capot' ? (numbers[0] ?? 'capot') : 'capot')}
        >
          {m.bids.capotShort}
        </button>
      </div>
      <div className="bid-actions">
        <button className="btn-pass" onClick={() => act({ type: 'pass', seat: HUMAN })}>
          {m.bidding.pass}
        </button>
        <button className="btn-bid" disabled={!strain || value === null} onClick={submit}>
          {m.bidding.play}
        </button>
      </div>
    </div>
  );
}

/**
 * Кнопки над рукой: контр и реконтр (вне очереди, пока идёт торг)
 * и выбор на первом ходу — объявлять комбинацию или нет.
 */
export function GameActions({ view, act }: Props) {
  const { m } = useI18n();
  const doubling = view.legalActions.find((a) => a.type === 'contra' || a.type === 'recontra');
  const declaring = view.legalActions.some((a) => a.type === 'declare');

  if (declaring) {
    return (
      <div className="game-actions">
        <button className="btn-declare" onClick={() => act({ type: 'declare', seat: HUMAN, declare: true })}>
          {m.declare.yes}
        </button>
        <button className="btn-dark" onClick={() => act({ type: 'declare', seat: HUMAN, declare: false })}>
          {m.declare.no}
        </button>
      </div>
    );
  }
  if (!doubling) return null;
  return (
    <div className="game-actions">
      <button className="btn-contra" onClick={() => act(doubling)}>
        {doubling.type === 'contra' ? m.bidding.contra : m.bidding.recontra}
      </button>
    </div>
  );
}
