import { useEffect, useState } from 'react';
import { DEFAULT_RULES, RULE_COUNT } from '@blot/bots';
import { RULE_GROUPS, SHADOWED_BY, sameRules, type CloneSettings, type RuleNumber } from '../game/cloneSettings';
import { format } from '../i18n/format';
import { useI18n } from '../i18n/I18nProvider';

interface CloneSettingsPanelProps {
  clone: CloneSettings;
  onClose: () => void;
}

/** Настройка клона: 42 пункта «Да / Нет» по группам, как в правилах. */
export function CloneSettingsPanel({ clone, onClose }: CloneSettingsPanelProps) {
  const { m } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const enabled = clone.rules.size;
  const isDefault = sameRules(clone.rules, DEFAULT_RULES);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-label={m.clone.title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div>
            <h2>{m.clone.title}</h2>
            <p>{format(m.clone.intro, { name: m.seats[2] })}</p>
          </div>
          <button className="icon-btn sheet-close" aria-label={m.clone.close} onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="sheet-body">
          {RULE_GROUPS.map((group) => (
            <section key={group.id} className="rule-group">
              <h3>{m.clone.groups[group.id]}</h3>
              {group.rules.map((n) => (
                <RuleRow
                  key={n}
                  n={n}
                  on={clone.rules.has(n)}
                  expanded={open === n}
                  onExpand={() => setOpen(open === n ? null : n)}
                  onChange={(value) => clone.setRule(n, value)}
                  shadowedBy={SHADOWED_BY[n]}
                  shadowed={SHADOWED_BY[n] !== undefined && clone.rules.has(SHADOWED_BY[n])}
                />
              ))}
            </section>
          ))}
        </div>

        <footer className="sheet-foot">
          <span>{format(m.clone.enabled, { on: enabled, total: RULE_COUNT })}</span>
          <button className="btn-ghost" onClick={clone.reset} disabled={isDefault}>
            {m.clone.reset}
          </button>
        </footer>
      </section>
    </div>
  );
}

interface RuleRowProps {
  n: RuleNumber;
  on: boolean;
  /** Пункт, на «Да» которого этот пункт не действует. */
  shadowedBy: RuleNumber | undefined;
  shadowed: boolean;
  expanded: boolean;
  onExpand: () => void;
  onChange: (on: boolean) => void;
}

function RuleRow({ n, on, shadowedBy, shadowed, expanded, onExpand, onChange }: RuleRowProps) {
  const { m } = useI18n();
  const rule = m.clone.rules[n];
  return (
    <div className={`rule ${shadowed ? 'shadowed' : ''}`}>
      <span className="rule-num">{n}</span>
      <button className="rule-text" aria-expanded={expanded} onClick={onExpand}>
        {rule.text}
        {shadowed && <span className="rule-note">{format(m.clone.shadowed, { n: shadowedBy! })}</span>}
        {expanded && <span className="rule-original">{format(m.clone.original, { text: rule.original })}</span>}
      </button>
      <div className="yes-no" role="group" aria-label={format(m.clone.ruleAria, { n })}>
        <button className={on ? 'chosen yes' : ''} aria-pressed={on} onClick={() => onChange(true)}>
          {m.clone.yes}
        </button>
        <button className={!on ? 'chosen no' : ''} aria-pressed={!on} onClick={() => onChange(false)}>
          {m.clone.no}
        </button>
      </div>
    </div>
  );
}
