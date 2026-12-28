import { useState } from 'react';
import { type Action, type BidValue, type PlayerView, type Strain } from '@blot/engine';
import { strainLabel } from '../game/labels';
import { HUMAN } from '../game/game';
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
 * Контр и реконтр можно сказать и вне очереди: тогда на месте панели только эта кнопка.
 */
export function BidPanel({ view, act }: Props) {
  if (view.phase !== 'bidding') return null;
  if (view.turn !== HUMAN) {
    if (!findDoubling(view)) return null;
    return (
      <div className="bid-panel only-contra" role="group">
        <DoublingButton view={view} act={act} />
      </div>
    );
  }
  return <BidPanelBody key={view.bidding.calls.length} view={view} act={act} />;
}

function findDoubling(view: PlayerView) {
  return view.legalActions.find((a) => a.type === 'contra' || a.type === 'recontra');
}

function DoublingButton({ view, act }: Props) {
  const { m } = useI18n();
  const doubling = findDoubling(view);
  if (!doubling) return null;
  return (
    <button className="btn-contra" onClick={() => act(doubling)}>
      {doubling.type === 'contra' ? m.bidding.contra : m.bidding.recontra}
    </button>
  );
}

function BidPanelBody({ view, act }: Props) {
  const { m } = useI18n();
  const bids = view.legalActions.filter((a): a is BidAction => a.type === 'bid');
  const numbers = [...new Set(bids.flatMap((b) => (typeof b.value === 'number' ? [b.value] : [])))].sort((a, b) => a - b);
  const capotAllowed = bids.some((b) => b.value === 'capot');
  const [strain, setStrain] = useState<Strain | null>(view.bidding.high?.strain ?? null);
  const [index, setIndex] = useState(0);
  const [capot, setCapot] = useState(numbers.length === 0 && capotAllowed);
  const value: BidValue | null = capot ? 'capot' : (numbers[index] ?? null);

  // Число листается кнопками − и +, капут — отдельная кнопка: он старше любого числа.
  const step = (delta: number) => {
    if (capot) setCapot(false);
    else setIndex((i) => Math.min(Math.max(i + delta, 0), numbers.length - 1));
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
        <button
          className="bid-step"
          aria-label={m.bidding.less}
          disabled={numbers.length === 0 || (!capot && index === 0)}
          onClick={() => step(-1)}
        >
          −
        </button>
        <div className="bid-value">{value === null ? '' : value === 'capot' ? m.bids.capotShort : value}</div>
        <button
          className="bid-step"
          aria-label={m.bidding.more}
          disabled={numbers.length === 0 || (!capot && index === numbers.length - 1)}
          onClick={() => step(1)}
        >
          +
        </button>
        <button
          className={`bid-capot ${capot ? 'selected' : ''}`}
          title={m.bids.capot}
          aria-pressed={capot}
          disabled={!capotAllowed || (capot && numbers.length === 0)}
          onClick={() => setCapot(!capot)}
        >
          {m.bids.capotShort}
        </button>
      </div>
      <div className="bid-actions">
        <button className="btn-pass" onClick={() => act({ type: 'pass', seat: HUMAN })}>
          {m.bidding.pass}
        </button>
        <DoublingButton view={view} act={act} />
        <button className="btn-bid" disabled={!strain || value === null} onClick={submit}>
          {m.bidding.play}
        </button>
      </div>
    </div>
  );
}

/** Кнопки над рукой: выбор на первом ходу — объявлять комбинацию или нет. */
export function DeclareActions({ view, act }: Props) {
  const { m } = useI18n();
  if (!view.legalActions.some((a) => a.type === 'declare')) return null;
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
