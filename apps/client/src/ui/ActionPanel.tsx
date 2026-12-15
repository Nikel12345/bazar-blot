import { useState } from 'react';
import { STRAINS, type Action, type BidValue, type PlayerView } from '@blot/engine';
import { bidLabel, bidValueLabel, strainLabel } from '../game/labels';
import { HUMAN } from '../game/useLocalGame';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';

type BidAction = Extract<Action, { type: 'bid' }>;
type SpecialAction = Extract<Action, { type: 'contra' | 'recontra' }>;

interface ActionPanelProps {
  view: PlayerView;
  act: (action: Action) => void;
}

/**
 * Действия торга в центре стола. В свой ход — компактная панель заявки,
 * вне очереди — только кнопка контра/реконтра, если она доступна.
 */
export function ActionPanel({ view, act }: ActionPanelProps) {
  if (view.phase !== 'bidding') return null;
  const special = view.legalActions.find((a): a is SpecialAction => a.type === 'contra' || a.type === 'recontra');

  if (view.turn === HUMAN) {
    return <BiddingPanel key={view.bidding.calls.length} view={view} act={act} special={special} />;
  }
  if (!special) return null;
  return (
    <div className="table-actions">
      <SpecialButton action={special} act={act} />
    </div>
  );
}

function SpecialButton({ action, act }: { action: SpecialAction; act: (a: Action) => void }) {
  const { m } = useI18n();
  return (
    <button className="btn-contra" onClick={() => act(action)}>
      {m.bidding[action.type]}
    </button>
  );
}

interface BiddingPanelProps {
  view: PlayerView;
  act: (action: Action) => void;
  special: SpecialAction | undefined;
}

/** Число заявки, масть, «Пас». Во время «добавить заказ» пас называется «Нет». */
function BiddingPanel({ view, act, special }: BiddingPanelProps) {
  const { m } = useI18n();
  const bids = view.legalActions.filter((a): a is BidAction => a.type === 'bid');
  const values = [...new Set(bids.map((b) => b.value))] as BidValue[];
  const [value, setValue] = useState<BidValue | null>(values[0] ?? null);
  const high = view.bidding.high;
  const isOffer = view.bidding.addOffer !== null;

  return (
    <div className="table-actions bid-panel">
      <div className="bid-caption">
        {isOffer ? m.bidding.addOffer : m.bidding.yourBid}
        {high && (
          <span className="muted"> · {format(m.bidding.current, { bid: bidLabel(m, high.value, high.strain) })}</span>
        )}
      </div>
      {values.length > 0 && (
        <div className="bid-values">
          {values.map((v) => (
            <button
              key={String(v)}
              className={`chip ${v === value ? 'selected' : ''} ${v === 'capot' ? 'capot' : ''}`}
              onClick={() => setValue(v)}
            >
              {bidValueLabel(m, v)}
            </button>
          ))}
        </div>
      )}
      <div className="bid-strains">
        {STRAINS.map((strain) => (
          <button
            key={strain}
            className={`strain ${strain === 'H' || strain === 'D' ? 'red' : ''} ${strain === 'NT' ? 'nt' : ''}`}
            disabled={value === null}
            title={strain === 'NT' ? m.bids.noTrumpFull : undefined}
            onClick={() => value !== null && act({ type: 'bid', seat: HUMAN, value, strain })}
          >
            {strainLabel(m, strain)}
          </button>
        ))}
      </div>
      <div className="bid-actions">
        {special && <SpecialButton action={special} act={act} />}
        <button className="btn-pass" onClick={() => act({ type: 'pass', seat: HUMAN })}>
          {isOffer ? m.bidding.decline : m.bidding.pass}
        </button>
      </div>
    </div>
  );
}
