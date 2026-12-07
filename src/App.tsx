import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveAliases, type ResolvedAliases } from './data/aliasIndex';
import { customAliasMap, useCustomAliases } from './data/customAliases';
import { buildDex, type Dex } from './data/dex';
import {
  applyUpdate, checkForUpdate, loadInitial, loadRegulation,
  type DataBundle, type UpdateInfo,
} from './data/loader';
import { applyOverrides } from './data/overrides';
import { deleteSaved, emptyBuild, listSaved, saveBuild, type SavedBuild } from './data/saved';
import type { RegulationData } from './data/types';
import { planHits, type FieldState, type SideBuild } from './engine/damage';
import type { SearchContext } from './search/fuzzy';
import { FieldPanel } from './ui/FieldPanel';
import { MonPanel } from './ui/MonPanel';
import { Picker } from './ui/Picker';
import { ResultPanel } from './ui/ResultPanel';
import { SettingsPanel } from './ui/SettingsPanel';
import { SpeedPanel } from './ui/SpeedPanel';

type Tab = 'calc' | 'speed' | 'settings';

/** 威力不是固定值、要看當下局勢才算得出來的招。 */
const DYNAMIC_POWER = new Set([
  'fixedDamageLevel', 'fixedDamageTargetHp',
  'powerByTargetWeight', 'powerByWeightRatio', 'powerByAttackerHp',
]);

const DEFAULT_FIELD: FieldState = {
  format: 'double',
  weather: 'none',
  terrain: 'none',
  reflect: false,
  lightScreen: false,
  crit: false,
  targetCount: 1,
  attackerWasHit: false,
  multiHitCount: null,
};

function makeBuild(data: RegulationData, index: number): SideBuild {
  const species = data.pokemon[Math.min(index, data.pokemon.length - 1)];
  const neutral = data.natures.find((n) => !n.up && !n.down) ?? data.natures[0];
  const build = emptyBuild(
    species.id, data.mechanics.level.default, data.mechanics.ivs.default, neutral.id
  );
  build.abilityId = species.abilities[0] ?? null;
  return build;
}

export default function App() {
  const [bundle, setBundle] = useState<DataBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('calc');
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [overrideTick, setOverrideTick] = useState(0);

  const [attacker, setAttacker] = useState<SideBuild | null>(null);
  const [defender, setDefender] = useState<SideBuild | null>(null);
  const [moveId, setMoveId] = useState<string | null>(null);
  const [field, setField] = useState<FieldState>(DEFAULT_FIELD);
  const [saved, setSaved] = useState<SavedBuild[]>([]);
  /** 招式選單是否不分學習表、全部列出 */
  const [showAllMoves, setShowAllMoves] = useState(false);

  // --- 初次載入 ---
  useEffect(() => {
    loadInitial()
      .then((b) => {
        setBundle(b);
        setAttacker(makeBuild(b.regulation, 0));
        setDefender(makeBuild(b.regulation, 1));
        setMoveId(b.regulation.moves.find((m) => m.category !== 'status')?.id ?? null);
        setSaved(listSaved(b.regulation.id));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  // --- 背景檢查更新（不擋畫面） ---
  useEffect(() => {
    if (!bundle) return;
    let cancelled = false;
    checkForUpdate(bundle.manifest).then((u) => { if (!cancelled && u) setUpdate(u); });
    return () => { cancelled = true; };
  }, [bundle?.manifest.dataVersion]);

  // --- 疊上本地覆寫後的 Dex ---
  const dex: Dex | null = useMemo(() => {
    if (!bundle) return null;
    const { data } = applyOverrides(bundle.regulation, bundle.manifest.dataVersion);
    return buildDex(data);
    // overrideTick 讓設定頁改完覆寫後能即時反映
  }, [bundle, overrideTick]);

  // 搜尋需要的注音與鍵盤對照（來自資料，不是寫死的）
  const ctx: SearchContext | null = useMemo(() => {
    if (!bundle) return null;
    return { zhuyin: bundle.zhuyin, keyboardToZhuyin: bundle.shared.keyboardToZhuyin };
  }, [bundle]);

  // 訂閱自訂別名：新增或刪除後搜尋索引要跟著更新
  const customList = useCustomAliases();

  const aliasInfo: Record<string, ResolvedAliases> = useMemo(() => {
    if (!dex) return {};
    return resolveAliases(
      bundle?.aliases ?? null,
      dex.data.pokemon.map((p) => p.id),
      customAliasMap()
    );
    // customList 只是用來觸發重算
  }, [dex, bundle?.aliases, customList]);

  const extraAliases = useMemo(
    () => Object.fromEntries(Object.entries(aliasInfo).map(([id, info]) => [id, info.aliases])),
    [aliasInfo]
  );

  const switchRegulation = useCallback(async (regId: string) => {
    if (!bundle || regId === bundle.regulation.id) return;
    try {
      const data = await loadRegulation(bundle.manifest, regId);
      setBundle({ ...bundle, regulation: data });
      setAttacker(makeBuild(data, 0));
      setDefender(makeBuild(data, 1));
      setMoveId(data.moves.find((m) => m.category !== 'status')?.id ?? null);
      setSaved(listSaved(data.id));
      setField(DEFAULT_FIELD);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [bundle]);

  const onCheck = useCallback(() => {
    if (!bundle) return;
    setChecking(true);
    checkForUpdate(bundle.manifest)
      .then((u) => setUpdate(u))
      .finally(() => setChecking(false));
  }, [bundle]);

  const onApply = useCallback(() => {
    if (!bundle || !update) return;
    applyUpdate(update, bundle.regulation.id)
      .then((b) => { setBundle(b); setUpdate(null); })
      .catch((e: Error) => setError(`更新失敗：${e.message}`));
  }, [bundle, update]);

  if (error) {
    return <div className="app"><div className="alert bad" style={{ marginTop: 40 }}><span>✕</span><div>{error}</div></div></div>;
  }
  if (!bundle || !dex || !ctx || !attacker || !defender) {
    return <div className="app"><div className="loading">載入資料中…</div></div>;
  }

  const mech = dex.data.mechanics;
  // 招式選單預設只列攻方學得會的。資料有學習表時才過濾，
  // 沒有的賽制（Champions 的人工名單）招式池本來就小，全部可選即可。
  const learnset = dex.data.learnsets?.[attacker.speciesId];
  const canFilterMoves = !!learnset && learnset.length > 0;
  const selectableMoves =
    canFilterMoves && !showAllMoves
      ? (() => {
          const list = learnset.map((i) => dex.data.moves[i]).filter(Boolean);
          // 目前選中的招式就算不在學習表裡也要留著，否則選單會顯示空白
          if (moveId && !list.some((m) => m.id === moveId)) {
            const current = dex.data.moves.find((m) => m.id === moveId);
            if (current) list.unshift(current);
          }
          return list;
        })()
      : dex.data.moves;

  // 連續攻擊的段數選單：要知道攻方的道具／特性（機靈骰子、連續攻擊）才算得出下限
  const selectedMove = moveId ? dex.data.moves.find((m) => m.id === moveId) : undefined;
  const attackerEffects = [
    ...(attacker.itemId ? dex.items.get(attacker.itemId)?.effects ?? [] : []),
    ...(attacker.abilityId ? dex.abilities.get(attacker.abilityId)?.effects ?? [] : []),
  ];
  const hitPlan = selectedMove
    ? planHits(selectedMove, attackerEffects, field)
    : { hits: 1 };

  const doSave = (role: '攻方' | '守方', build: SideBuild) => {
    const species = dex.species.get(build.speciesId);
    const name = prompt('配置名稱', `${species?.name.zhHant ?? ''} ${role}`);
    if (name === null) return;
    saveBuild(name, dex.data.id, build);
    setSaved(listSaved(dex.data.id));
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-row">
          <h1>寶可夢傷害計算器</h1>
          <span className="badge">{mech.label}</span>
        </div>

        <div className="row" style={{ marginTop: 8 }}>
          <label className="field">
            對戰平台 / 賽制
            <select value={dex.data.id} onChange={(e) => switchRegulation(e.target.value)}>
              {bundle.manifest.regulations.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="tabs">
          <button data-active={tab === 'calc'} onClick={() => setTab('calc')}>傷害</button>
          <button data-active={tab === 'speed'} onClick={() => setTab('speed')}>速度線</button>
          <button data-active={tab === 'settings'} onClick={() => setTab('settings')}>
            資料{update ? ' ●' : ''}
          </button>
        </div>
      </header>

      {mech.investment.kind === 'sp' && tab === 'calc' && (
        <div className="alert info">
          <span>ℹ</span>
          <div>
            Champions 採 SP 制：總共 {mech.investment.total} 點、單項上限 {mech.investment.perStat} 點、
            1 SP = 1 點實數值；個體值固定 {mech.ivs.default}、等級固定 {mech.level.default}。
            太晶尚未實裝，因此不顯示太晶選項。
          </div>
        </div>
      )}

      {tab === 'calc' && (
        <>
          <MonPanel
            title="攻方" role="attacker" dex={dex} ctx={ctx}
            build={attacker} onChange={setAttacker}
            extraAliases={extraAliases} aliasInfo={aliasInfo}
          />

          <div className="panel">
            <h2>招式</h2>
            <div className="row">
              <Picker
                label="選擇招式"
                items={selectableMoves}
                value={moveId}
                onChange={setMoveId}
                ctx={ctx}
                kind="move"
                describe={(m) => {
                  if (m.category === 'status') return '變化';
                  // 威力由局勢決定的招，資料裡的 power 只是佔位值，不能直接秀出來
                  const dynamic = m.effects?.some((e) => DYNAMIC_POWER.has(e.type));
                  const shown = dynamic ? '視情況' : m.power ?? '不固定';
                  return `${dex.data.typeNames[m.type]}・威力 ${shown}`;
                }}
              />
            </div>
            {hitPlan.range && (
              <div className="row" style={{ marginTop: 6 }}>
                <div className="chips">
                  <span className="small muted" style={{ alignSelf: 'center' }}>連續攻擊段數</span>
                  {Array.from(
                    { length: hitPlan.range.max - hitPlan.range.min + 1 },
                    (_, i) => hitPlan.range!.min + i
                  ).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="chip"
                      data-on={hitPlan.hits === n}
                      onClick={() => setField((f) => ({ ...f, multiHitCount: n }))}
                    >
                      {n} 下
                    </button>
                  ))}
                </div>
              </div>
            )}

            {canFilterMoves && (
              <div className="row" style={{ marginTop: 6 }}>
                <div className="chips">
                  <button
                    type="button"
                    className="chip"
                    data-on={!showAllMoves}
                    onClick={() => setShowAllMoves(false)}
                  >
                    只列學得會的 {learnset.length}
                  </button>
                  <button
                    type="button"
                    className="chip"
                    data-on={showAllMoves}
                    onClick={() => setShowAllMoves(true)}
                  >
                    全部 {dex.data.moves.length}
                  </button>
                </div>
              </div>
            )}
          </div>

          <MonPanel
            title="守方" role="defender" dex={dex} ctx={ctx}
            build={defender} onChange={setDefender}
            extraAliases={extraAliases} aliasInfo={aliasInfo}
          />

          <FieldPanel dex={dex} field={field} onChange={setField} />

          <ResultPanel dex={dex} attacker={attacker} defender={defender} moveId={moveId} field={field} />

          <div className="panel">
            <h2>儲存配置</h2>
            <div className="row">
              <button type="button" onClick={() => doSave('攻方', attacker)}>儲存攻方</button>
              <button type="button" onClick={() => doSave('守方', defender)}>儲存守方</button>
            </div>
            {saved.length === 0 ? (
              <div className="small muted" style={{ marginTop: 8 }}>尚未儲存任何配置。</div>
            ) : (
              saved.map((s) => (
                <div className="saved-item" key={s.id}>
                  <span className="grow">
                    {s.name}
                    <span className="muted small">　{dex.species.get(s.build.speciesId)?.name.zhHant ?? s.build.speciesId}</span>
                  </span>
                  <button type="button" className="tiny" onClick={() => setAttacker(structuredClone(s.build))}>→攻方</button>
                  <button type="button" className="tiny" onClick={() => setDefender(structuredClone(s.build))}>→守方</button>
                  <button
                    type="button" className="tiny ghost"
                    onClick={() => { deleteSaved(s.id); setSaved(listSaved(dex.data.id)); }}
                  >刪除</button>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {tab === 'speed' && <SpeedPanel dex={dex} me={attacker} />}

      {tab === 'settings' && (
        <SettingsPanel
          dex={dex}
          bundle={bundle}
          aliasInfo={aliasInfo}
          update={update}
          checking={checking}
          onCheck={onCheck}
          onApply={onApply}
          onOverridesChanged={() => setOverrideTick((t) => t + 1)}
        />
      )}
    </div>
  );
}
