import type { Dex } from '../data/dex';
import type { ResolvedAliases } from '../data/aliasIndex';
import type { StatKey, Status, TeraType, TypeKey } from '../data/types';
import type { SearchContext } from '../search/fuzzy';
import { AliasEditor } from './AliasEditor';
import type { SideBuild } from '../engine/damage';
import { calcAllStats, remainingInvestment, STAT_KEYS, STAT_LABELS } from '../engine/stats';
import { Picker } from './Picker';

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: 'none', label: '無異常' },
  { value: 'burn', label: '燒傷' },
  { value: 'paralysis', label: '麻痺' },
  { value: 'poison', label: '中毒' },
  { value: 'toxic', label: '劇毒' },
  { value: 'sleep', label: '睡眠' },
  { value: 'freeze', label: '冰凍' },
];

interface Props {
  title: string;
  role: 'attacker' | 'defender';
  dex: Dex;
  ctx: SearchContext;
  build: SideBuild;
  onChange: (b: SideBuild) => void;
  /** speciesId → 可搜尋的別名（全圖鑑舊譯名 + 自訂） */
  extraAliases: Record<string, string[]>;
  /** speciesId → 別名詳情（含來源標示） */
  aliasInfo: Record<string, ResolvedAliases>;
}

export function MonPanel({ title, role, dex, ctx, build, onChange, extraAliases, aliasInfo }: Props) {
  const mech = dex.data.mechanics;
  const species = dex.species.get(build.speciesId);
  const nature = dex.natures.get(build.natureId);
  const unit = mech.investment.kind === 'sp' ? 'SP' : '努力';

  const stats = species
    ? calcAllStats(species.base, build.level, build.ivs, build.invest, nature, mech)
    : null;

  const aliasSources = Object.fromEntries(
    Object.entries(aliasInfo).map(([id, info]) => [id, info.sources])
  );
  const left = remainingInvestment(build.invest, mech);

  const patch = (p: Partial<SideBuild>) => onChange({ ...build, ...p });

  const setInvest = (stat: StatKey, raw: number) => {
    const v = Math.max(0, Math.min(mech.investment.perStat, Math.round(raw / mech.investment.step) * mech.investment.step));
    patch({ invest: { ...build.invest, [stat]: v } });
  };

  const setIv = (stat: StatKey, raw: number) => {
    const v = Math.max(mech.ivs.min, Math.min(mech.ivs.max, Math.round(raw)));
    patch({ ivs: { ...build.ivs, [stat]: v } });
  };

  const setBoost = (stat: StatKey, v: number) => {
    patch({ boosts: { ...build.boosts, [stat]: Math.max(-6, Math.min(6, v)) } });
  };

  const abilityOptions = species
    ? species.abilities.map((id) => dex.abilities.get(id)).filter((a): a is NonNullable<typeof a> => !!a)
    : [];

  return (
    <div className={`panel ${role}`}>
      <h2>{title}</h2>

      <div className="row">
        <Picker
          label="選擇寶可夢"
          items={dex.data.pokemon}
          value={build.speciesId}
          onChange={(id) => {
            if (!id) return;
            const sp = dex.species.get(id);
            patch({ speciesId: id, abilityId: sp?.abilities[0] ?? null, teraActive: false });
          }}
          ctx={ctx}
          kind="pokemon"
          extraAliases={extraAliases}
          aliasSources={aliasSources}
          describe={(p) => p.types.map((t) => dex.data.typeNames[t as TypeKey]).join('/')}
        />
      </div>

      {species && (
        <AliasEditor
          speciesId={species.id}
          speciesName={species.name.zhHant}
          builtIn={aliasInfo[species.id]}
        />
      )}

      <div className="row">
        <Picker
          label="道具"
          items={dex.data.items}
          value={build.itemId}
          onChange={(id) => patch({ itemId: id })}
          ctx={ctx}
          kind="item"
          allowNone
          noneLabel="不攜帶道具"
        />
        <label className="field">
          特性
          <select
            value={build.abilityId ?? ''}
            onChange={(e) => patch({ abilityId: e.target.value || null })}
          >
            <option value="">無</option>
            {abilityOptions.map((a) => (
              <option key={a.id} value={a.id}>{a.name.zhHant}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="row">
        <label className="field">
          {mech.natureLabel}
          <select value={build.natureId} onChange={(e) => patch({ natureId: e.target.value })}>
            {dex.data.natures.map((n) => (
              <option key={n.id} value={n.id}>
                {n.zhHant}
                {n.up && n.down ? `（+${STAT_LABELS[n.up]} -${STAT_LABELS[n.down]}）` : '（無修正）'}
              </option>
            ))}
          </select>
        </label>
        {!mech.level.fixed && (
          <label className="field" style={{ maxWidth: 90 }}>
            等級
            <input
              type="number" min={mech.level.min} max={mech.level.max} value={build.level}
              onChange={(e) => patch({ level: Math.max(mech.level.min, Math.min(mech.level.max, Number(e.target.value) || 1)) })}
            />
          </label>
        )}
        <label className="field" style={{ maxWidth: 110 }}>
          狀態
          <select value={build.status} onChange={(e) => patch({ status: e.target.value as Status })}>
            {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {/* 六圍 */}
      <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <span className="small muted">
          實數值 ／ {unit}
          {mech.ivs.enabled ? ' ／ 個體' : '（個體固定 31）'}
        </span>
        <span className="small" style={{ color: left < 0 ? 'var(--bad)' : 'var(--muted)' }}>
          剩餘 {left} {unit}
        </span>
      </div>

      <div className="stat-grid" style={{ marginTop: 6 }}>
        {STAT_KEYS.map((stat) => (
          <div className="stat-cell" key={stat}>
            <div className="name">
              {STAT_LABELS[stat]}
              {nature?.up === stat && nature.up !== nature.down && <span style={{ color: 'var(--good)' }}> ▲</span>}
              {nature?.down === stat && nature.up !== nature.down && <span style={{ color: 'var(--bad)' }}> ▼</span>}
            </div>
            <div className="value">{stats ? stats[stat] : '—'}</div>
            <input
              type="number" min={0} max={mech.investment.perStat} step={mech.investment.step}
              value={build.invest[stat]}
              onChange={(e) => setInvest(stat, Number(e.target.value) || 0)}
            />
            {mech.ivs.enabled && (
              <input
                type="number" min={mech.ivs.min} max={mech.ivs.max} value={build.ivs[stat]}
                onChange={(e) => setIv(stat, Number(e.target.value) || 0)}
                title="個體值"
              />
            )}
          </div>
        ))}
      </div>

      {/* 能力階級 */}
      <div className="row" style={{ marginTop: 10 }}>
        <span className="small muted" style={{ width: '100%' }}>能力階級</span>
        {(['atk', 'def', 'spa', 'spd', 'spe'] as StatKey[]).map((stat) => (
          <label className="field" key={stat} style={{ minWidth: 60 }}>
            {STAT_LABELS[stat]}
            <select value={build.boosts[stat]} onChange={(e) => setBoost(stat, Number(e.target.value))}>
              {[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map((v) => (
                <option key={v} value={v}>{v > 0 ? `+${v}` : v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {/* HP 百分比：實戰只看得到血條 */}
      <div className="row" style={{ marginTop: 10 }}>
        <label className="field">
          目前 HP：{Math.round(build.hpPercent * 100)}%
          {stats && <span className="muted"> （約 {Math.round(stats.hp * build.hpPercent)} / {stats.hp}）</span>}
          <input
            type="range" min={1} max={100} value={Math.round(build.hpPercent * 100)}
            onChange={(e) => patch({ hpPercent: Number(e.target.value) / 100 })}
          />
        </label>
      </div>

      {/* 太晶：只有支援的平台才出現 */}
      {mech.tera.enabled && (
        <div className="row" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="chip"
            data-on={build.teraActive}
            onClick={() => patch({ teraActive: !build.teraActive, teraType: build.teraType ?? species?.types[0] ?? null })}
          >
            太晶化 {build.teraActive ? '開' : '關'}
          </button>
          {build.teraActive && (
            <label className="field" style={{ maxWidth: 140 }}>
              太晶屬性
              <select
                value={build.teraType ?? ''}
                onChange={(e) => patch({ teraType: (e.target.value || null) as TeraType | null })}
              >
                {Object.entries(dex.data.typeNames).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
                {/* 星晶不在相剋表裡：它不換防禦屬性，只加攻擊面的倍率 */}
                <option value="stellar">星晶</option>
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
