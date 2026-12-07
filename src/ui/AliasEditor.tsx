import { useState } from 'react';
import {
  addCustomAlias, removeCustomAlias, useCustomAliases,
} from '../data/customAliases';
import type { ResolvedAliases } from '../data/aliasIndex';

interface Props {
  speciesId: string;
  speciesName: string;
  /** 這隻目前所有可搜尋的別名（官方名、各地區舊譯、民間譯名、自訂），含來源標示 */
  builtIn?: ResolvedAliases;
}

/** 掛在寶可夢卡片上的「＋ 自訂別名」。 */
export function AliasEditor({ speciesId, speciesName, builtIn }: Props) {
  const custom = useCustomAliases(speciesId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [showBuiltIn, setShowBuiltIn] = useState(false);

  const submit = () => {
    const result = addCustomAlias(speciesId, draft);
    if (result.ok) {
      setDraft('');
      setMessage(null);
      setOpen(false);
    } else {
      setMessage(result.reason);
      // 撞名只是提醒，別名其實已經加進去了
      if (result.reason.startsWith('已新增')) setDraft('');
    }
  };

  const builtInList = builtIn?.aliases ?? [];

  return (
    <div className="alias-editor">
      <div className="chips">
        {custom.map((a) => (
          <span className="chip alias-chip" key={a.id} title={`自訂別名：${a.alias}`}>
            {a.alias}
            <button
              type="button"
              className="alias-x"
              onClick={() => removeCustomAlias(a.id)}
              aria-label={`刪除別名 ${a.alias}`}
            >×</button>
          </span>
        ))}

        <button type="button" className="chip" onClick={() => { setOpen((o) => !o); setMessage(null); }}>
          ＋ 自訂別名
        </button>

        {builtInList.length > 0 && (
          <button type="button" className="chip" data-on={showBuiltIn} onClick={() => setShowBuiltIn((v) => !v)}>
            全部別名 {builtInList.length}
          </button>
        )}
      </div>

      {open && (
        <div className="row" style={{ marginTop: 6 }}>
          <input
            autoFocus
            value={draft}
            placeholder={`幫「${speciesName}」取個外號`}
            maxLength={24}
            onChange={(e) => { setDraft(e.target.value); setMessage(null); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); submit(); }
              if (e.key === 'Escape') { setOpen(false); setMessage(null); }
            }}
          />
          <button type="button" className="primary" onClick={submit} disabled={!draft.trim()}>新增</button>
          <button type="button" className="ghost" onClick={() => { setOpen(false); setMessage(null); }}>取消</button>
        </div>
      )}

      {message && <div className="note" style={{ color: 'var(--warn)' }}>{message}</div>}

      {showBuiltIn && (
        <div className="note">
          {builtInList.map((a) => (
            <span key={a} className="alias-tag">
              {a}
              {builtIn?.sources[a] && <em>{builtIn.sources[a]}</em>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
