import { useMemo, useState } from 'react';
import type { Dex } from '../data/dex';
import type { SideBuild } from '../engine/damage';
import { solveSpeed } from '../engine/optimize';
import { calcAllStats } from '../engine/stats';
import { applySpeedModifiers, compareSpeed, speedTiers, type SpeedModifiers } from '../engine/speed';

interface Props {
  dex: Dex;
  me: SideBuild;
}

export function SpeedPanel({ dex, me }: Props) {
  const mech = dex.data.mechanics;
  const [mods, setMods] = useState<SpeedModifiers>({
    stage: 0, scarf: false, tailwind: false, paralysis: false, trickRoom: false,
  });
  const [envMods, setEnvMods] = useState<SpeedModifiers>({
    stage: 0, scarf: false, tailwind: false, paralysis: false, trickRoom: false,
  });

  const species = dex.species.get(me.speciesId);
  const nature = dex.natures.get(me.natureId);

  const mySpeed = useMemo(() => {
    if (!species) return 0;
    const raw = calcAllStats(species.base, me.level, me.ivs, me.invest, nature, mech).spe;
    const withItem = me.itemId === 'choicescarf' ? Math.floor(raw * 1.5) : raw;
    return applySpeedModifiers(withItem, { ...mods, scarf: false }, mech);
  }, [species, me, nature, mech, mods]);

  const tiers = useMemo(() => speedTiers(dex, envMods), [dex, envMods]);
  const cmp = useMemo(() => compareSpeed(tiers, mySpeed, envMods.trickRoom), [tiers, mySpeed, envMods.trickRoom]);

  const [targetId, setTargetId] = useState<string>('');
  const target = tiers.find((t) => t.speciesId === targetId);
  const needed = useMemo(() => {
    if (!target) return null;
    return solveSpeed(dex, me, target.max);
  }, [dex, me, target]);

  const toggle = (set: typeof setMods, key: keyof SpeedModifiers) =>
    set((m) => ({ ...m, [key]: !m[key] }));

  return (
    <>
      <div className="panel">
        <h2>我的速度</h2>
        <div className="result-main mono">{mySpeed}</div>
        <div className="result-sub">
          {species?.name.zhHant ?? '—'}
          {me.itemId === 'choicescarf' && '（含講究圍巾）'}
          ·　比環境 {cmp.total} 條速度線中的 {cmp.fasterThan} 條快
        </div>

        <div className="chips" style={{ marginTop: 10 }}>
          <button type="button" className="chip" data-on={mods.tailwind} onClick={() => toggle(setMods, 'tailwind')}>我方順風</button>
          <button type="button" className="chip" data-on={mods.paralysis} onClick={() => toggle(setMods, 'paralysis')}>我方麻痺</button>
          <label className="field" style={{ maxWidth: 110 }}>
            速度階級
            <select value={mods.stage} onChange={(e) => setMods((m) => ({ ...m, stage: Number(e.target.value) }))}>
              {[6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6].map((v) => (
                <option key={v} value={v}>{v > 0 ? `+${v}` : v}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <label className="field">
            要贏過誰？
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">（選一隻）</option>
              {dex.data.pokemon.map((p) => <option key={p.id} value={p.id}>{p.name.zhHant}</option>)}
            </select>
          </label>
        </div>
        {target && (
          <div className="solution">
            {target.name} 最速 <b>{target.max}</b>　→{' '}
            {needed
              ? <>你需要速度投資 <b>{needed.invest}</b> {mech.investment.kind === 'sp' ? 'SP' : '努力'}（速度 {needed.speed}）</>
              : <>就算點滿也追不過，考慮換加速性格或帶圍巾。</>}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>環境速度線</h2>
        <div className="chips">
          <button type="button" className="chip" data-on={envMods.tailwind} onClick={() => toggle(setEnvMods, 'tailwind')}>對手順風</button>
          <button type="button" className="chip" data-on={envMods.paralysis} onClick={() => toggle(setEnvMods, 'paralysis')}>對手麻痺</button>
          <button type="button" className="chip" data-on={envMods.trickRoom} onClick={() => toggle(setEnvMods, 'trickRoom')}>戲法空間</button>
        </div>

        <div className="small muted" style={{ marginTop: 8 }}>
          最速 = 滿投資＋加速性格　·　準速 = 滿投資中性　·　無投資 = 0 投資中性
          {envMods.trickRoom && '　·　戲法空間下越慢越先手'}
        </div>

        <div className="speed-row" style={{ color: 'var(--muted)', fontSize: 11 }}>
          <span>寶可夢</span><span>最速</span><span>準速</span><span>無投資</span>
        </div>
        <div className="speed-list">
          {tiers.map((t) => {
            const isMe = t.speciesId === me.speciesId;
            return (
              <div className={`speed-row${isMe ? ' me' : ''}`} key={t.speciesId}>
                <span>{t.name}<span className="n"> 種族 {t.baseSpe}</span></span>
                <span className={mySpeed >= t.max ? '' : 'n'}>{t.max}</span>
                <span className={mySpeed >= t.neutral ? '' : 'n'}>{t.neutral}</span>
                <span className={mySpeed >= t.min ? '' : 'n'}>{t.min}</span>
              </div>
            );
          })}
        </div>

        <div className="note">
          粗體代表你比那條線快。對手配置未知時，看「最速」與「準速」兩條就夠做決定。
        </div>
      </div>
    </>
  );
}
