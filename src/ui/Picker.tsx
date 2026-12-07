import { useEffect, useMemo, useRef, useState } from 'react';
import type { Named } from '../data/types';
import { buildSearchIndex, pushRecent, search, type SearchContext } from '../search/fuzzy';

interface Props<T extends Named> {
  label: string;
  items: T[];
  value: string | null;
  onChange: (id: string | null) => void;
  ctx: SearchContext;
  /** 最近使用的分類鍵 */
  kind: string;
  allowNone?: boolean;
  noneLabel?: string;
  /** 顯示在名稱右邊的附註 */
  describe?: (item: T) => string;
  /** 額外別名（全圖鑑舊譯名 + 使用者自訂），key 是 item.id */
  extraAliases?: Record<string, string[]>;
  /** 別名 → 來源說明，用來標示「香港譯名」「自訂」 */
  aliasSources?: Record<string, Record<string, string>>;
}

export function Picker<T extends Named>({
  label, items, value, onChange, ctx, kind, allowNone, noneLabel = '無',
  describe, extraAliases, aliasSources,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(
    () => buildSearchIndex(items, ctx, extraAliases),
    [items, ctx, extraAliases]
  );
  const results = useMemo(() => search(index, query, 30, kind), [index, query, kind]);
  const selected = items.find((i) => i.id === value) ?? null;

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (id: string | null) => {
    if (id) pushRecent(kind, id);
    onChange(id);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[active]) pick(results[active].item.id); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  return (
    <div className="picker grow" ref={boxRef}>
      <button type="button" className="picker-button" onClick={() => setOpen((o) => !o)}>
        <span className="grow">
          {selected ? selected.name.zhHant : <span className="muted">{label}</span>}
          {selected && describe && <span className="sub"> {describe(selected)}</span>}
        </span>
        <span className="muted small">▾</span>
      </button>

      {open && (
        <div className="picker-pop">
          <input
            ref={inputRef}
            value={query}
            placeholder="中文／注音／英文／舊譯名／外號…"
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
            autoComplete="off"
          />
          <div className="picker-list">
            {allowNone && (
              <div className="picker-item" onClick={() => pick(null)}>
                <span className="muted">{noneLabel}</span>
              </div>
            )}
            {results.map((hit, i) => {
              const src = hit.matchedAlias
                ? aliasSources?.[hit.item.id]?.[hit.matchedAlias]
                : undefined;
              return (
                <div
                  key={hit.item.id}
                  className="picker-item"
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(hit.item.id)}
                >
                  <span className="grow">
                    {hit.item.name.zhHant}
                    {hit.matchedAlias && (
                      <span className="alias-hit">
                        {hit.matchedAlias}
                        {src && <em>{src}</em>}
                      </span>
                    )}
                  </span>
                  <span className="muted small">
                    {describe ? describe(hit.item) : hit.item.name.en}
                  </span>
                </div>
              );
            })}
            {results.length === 0 && <div className="picker-empty">找不到符合的項目</div>}
          </div>
        </div>
      )}
    </div>
  );
}
