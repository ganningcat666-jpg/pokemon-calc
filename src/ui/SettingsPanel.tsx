import { useState } from 'react';
import type { Dex } from '../data/dex';
import {
  clearCache, getLastCheck, getRemoteBase, setRemoteBase, SUPPORTED_SCHEMA, type DataBundle, type UpdateInfo,
} from '../data/loader';
import { addOverride, listOverrides, removeOverride, type OverrideEntry } from '../data/overrides';
import { clearCustomAliases, removeCustomAlias, useCustomAliases } from '../data/customAliases';
import type { ResolvedAliases } from '../data/aliasIndex';

interface Props {
  dex: Dex;
  bundle: DataBundle;
  aliasInfo: Record<string, ResolvedAliases>;
  update: UpdateInfo | null;
  checking: boolean;
  onCheck: () => void;
  onApply: () => void;
  onOverridesChanged: () => void;
}

const SOURCE_LABEL: Record<DataBundle['source'], string> = {
  cache: '本機快取',
  bundled: 'App 內建',
  remote: '線上更新',
};

export function SettingsPanel({ dex, bundle, aliasInfo, update, checking, onCheck, onApply, onOverridesChanged }: Props) {
  const customAliases = useCustomAliases();
  const [base, setBase] = useState(getRemoteBase());
  const [overrides, setOverrides] = useState<OverrideEntry[]>(() => listOverrides(dex.data.id));
  const [moveId, setMoveId] = useState('');
  const [power, setPower] = useState('');

  const refresh = () => {
    setOverrides(listOverrides(dex.data.id));
    onOverridesChanged();
  };

  const addPowerOverride = () => {
    const p = Number(power);
    if (!moveId || !Number.isFinite(p)) return;
    addOverride(dex.data.id, {
      kind: 'moves',
      id: moveId,
      patch: { power: p, unverified: false },
      basedOnDataVersion: bundle.manifest.dataVersion,
      note: `威力改為 ${p}`,
    });
    setPower('');
    refresh();
  };

  return (
    <>
      <div className="panel">
        <h2>資料版本</h2>
        <div className="row">
          <div className="grow">
            <div className="mono">{bundle.manifest.dataVersion}</div>
            <div className="small muted">
              來源：{SOURCE_LABEL[bundle.source]}　·　schema v{bundle.manifest.schemaVersion}
              （App 支援 v{SUPPORTED_SCHEMA.min}–v{SUPPORTED_SCHEMA.max}）
            </div>
            <div className="small muted">
              上次檢查：{getLastCheck() ? new Date(getLastCheck()!).toLocaleString('zh-TW') : '尚未檢查'}
            </div>
          </div>
          <button type="button" onClick={onCheck} disabled={checking}>
            {checking ? '檢查中…' : '檢查更新'}
          </button>
        </div>

        {update && (
          <div className="alert info">
            <span>↑</span>
            <div className="grow">
              有新資料 {update.manifest.dataVersion}
              {update.changelog.length > 0 && (
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {update.changelog.slice(0, 6).map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              )}
              <div style={{ marginTop: 6 }}>
                <button type="button" className="primary tiny" onClick={onApply}>套用更新</button>
              </div>
            </div>
          </div>
        )}

        <div className="row" style={{ marginTop: 10 }}>
          <label className="field">
            資料來源網址（CDN）
            <input value={base} onChange={(e) => setBase(e.target.value)} placeholder="https://…" />
          </label>
          <button type="button" onClick={() => { setRemoteBase(base); onCheck(); }}>儲存</button>
        </div>
        <div className="note">
          平衡更新只會改這個網址上的 JSON；App 開啟時自動比對版本，不需要重新安裝。
          離線或網址連不上時，會沿用本機快取或 App 內建的資料。
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" className="ghost" onClick={() => { clearCache(); location.reload(); }}>
            清除快取並重新載入
          </button>
        </div>
      </div>

      <div className="panel">
        <h2>本地覆寫</h2>
        <div className="note" style={{ marginTop: 0 }}>
          官方補丁當天資料還沒更新時，可以自己先改一筆。資料版本一更新就自動失效。
        </div>

        <div className="row" style={{ marginTop: 8 }}>
          <label className="field">
            招式
            <select value={moveId} onChange={(e) => setMoveId(e.target.value)}>
              <option value="">（選擇招式）</option>
              {dex.data.moves.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name.zhHant}（威力 {m.power ?? '未確認'}）
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ maxWidth: 100 }}>
            新威力
            <input type="number" value={power} onChange={(e) => setPower(e.target.value)} />
          </label>
          <button type="button" onClick={addPowerOverride} disabled={!moveId || power === ''}>新增</button>
        </div>

        {overrides.length === 0 ? (
          <div className="small muted" style={{ marginTop: 8 }}>目前沒有本地覆寫。</div>
        ) : (
          overrides.map((o) => {
            const stale = o.basedOnDataVersion !== bundle.manifest.dataVersion;
            return (
              <div className="saved-item" key={`${o.kind}-${o.id}`}>
                <span className="grow">
                  {dex.moves.get(o.id)?.name.zhHant ?? o.id}
                  <span className="muted small">　{o.note}</span>
                  {stale && <span className="small" style={{ color: 'var(--warn)' }}>　（已失效）</span>}
                </span>
                <button
                  type="button" className="tiny ghost"
                  onClick={() => { removeOverride(dex.data.id, o.kind, o.id); refresh(); }}
                >刪除</button>
              </div>
            );
          })
        )}
      </div>

      <div className="panel">
        <h2>自訂別名</h2>
        <div className="note" style={{ marginTop: 0 }}>
          只存在這台裝置，不會上傳，也不會因為資料更新而消失。
          在「傷害」分頁的寶可夢卡片上按「＋ 自訂別名」就能新增。
        </div>

        {customAliases.length === 0 ? (
          <div className="small muted" style={{ marginTop: 8 }}>
            還沒有自訂別名。內建別名已經涵蓋官方名、各地區舊譯名與常見民間譯名。
          </div>
        ) : (
          <>
            {customAliases.map((a) => (
              <div className="saved-item" key={a.id}>
                <span className="grow">
                  <b>{a.alias}</b>
                  <span className="muted small">
                    　→ {dex.species.get(a.speciesId)?.name.zhHant ?? a.speciesId}
                  </span>
                </span>
                <button type="button" className="tiny ghost" onClick={() => removeCustomAlias(a.id)}>
                  刪除
                </button>
              </div>
            ))}
            <div className="row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="ghost"
                onClick={() => { if (confirm('確定要刪除全部自訂別名？')) clearCustomAliases(); }}
              >
                全部刪除（{customAliases.length}）
              </button>
            </div>
          </>
        )}
      </div>

      <div className="panel">
        <h2>內建別名表</h2>
        {bundle.aliases ? (
          <div className="small muted">
            全國圖鑑 {Object.keys(bundle.aliases.entries).length} 筆，
            目前賽制有 {Object.values(aliasInfo).reduce((n, i) => n + i.aliases.length, 0)} 個可搜尋別名。
            <br />
            來源：PokéAPI 開源圖鑑（官方繁中／簡中／日文／韓文名）
            ＋ 神奇寶貝百科 52Poké Wiki（台灣／香港／中國大陸譯名，含舊譯）
            ＋ 專案內的民間譯名知識庫。
            {bundle.aliases.generatedAt && (
              <><br />產生時間：{new Date(bundle.aliases.generatedAt).toLocaleString('zh-TW')}</>
            )}
          </div>
        ) : (
          <div className="small muted">
            這份資料沒有附別名表（schema v1）。搜尋仍可用中文、英文與資料內建的外號。
          </div>
        )}
        <div className="small muted" style={{ marginTop: 6 }}>
          注音表：{Object.keys(bundle.zhuyin).length} 字。自訂別名不論用什麼字，注音搜尋都有效。
        </div>
      </div>

      <div className="panel">
        <h2>關於資料</h2>
        <div className="small muted">
          目前載入：{dex.data.name}（{dex.data.pokemon.length} 隻 / {dex.data.moves.length} 招 /{' '}
          {dex.data.items.length} 道具）。
          <br />
          種子資料為示範用途，數值取自社群整理，尚未逐筆對照官方。
          正式使用前請用資料管線（scripts/build-data.mjs）接上游資料集。
        </div>
      </div>
    </>
  );
}
