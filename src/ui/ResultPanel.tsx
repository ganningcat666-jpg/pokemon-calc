import { useMemo } from 'react';
import type { Dex } from '../data/dex';
import { calculate, effectivenessLabel, type FieldState, type SideBuild } from '../engine/damage';
import { findEffect, hasEffect } from '../engine/effects';
import { koChance } from '../engine/ko';
import { describeBulkSolution, solveKO, solveSurvive } from '../engine/optimize';
import { STAT_LABELS } from '../engine/stats';

interface Props {
  dex: Dex;
  attacker: SideBuild;
  defender: SideBuild;
  moveId: string | null;
  field: FieldState;
}

export function ResultPanel({ dex, attacker, defender, moveId, field }: Props) {
  const mech = dex.data.mechanics;
  const move = moveId ? dex.moves.get(moveId) : undefined;

  const result = useMemo(
    () => (moveId ? calculate({ dex, attacker, defender, moveId, field }) : null),
    [dex, attacker, defender, moveId, field]
  );

  const ko = useMemo(() => {
    if (!result?.ok) return null;
    const defItem = defender.itemId ? dex.items.get(defender.itemId) : undefined;
    const pinch = findEffect(defItem?.effects, 'pinchHeal');
    return koChance({
      rolls: result.rolls,
      maxHp: result.defenderHp,
      currentHp: Math.max(1, Math.round(result.defenderHp * defender.hpPercent)),
      residualPerTurn: result.defenderResidual,
      focusSash: hasEffect(defItem?.effects, 'surviveWith1Hp') && defender.hpPercent >= 1,
      pinchHeal: pinch
        ? { fraction: pinch.fraction as number, threshold: pinch.threshold as number }
        : null,
    });
  }, [result, defender, dex]);

  // 配點建議：穩定吃下這一發 / 穩定打死對方
  const suggestion = useMemo(() => {
    if (!moveId || !move || move.category === 'status' || move.unverified) return null;
    const label = `${move.name.zhHant}`;
    const survive = solveSurvive(dex, defender, [{ attacker, moveId, field, label }]);
    const kill = solveKO(dex, attacker, { defender, moveId, field, label });
    return { survive, kill };
  }, [dex, attacker, defender, moveId, move, field]);

  if (!moveId || !move) {
    return <div className="panel"><h2>計算結果</h2><div className="muted small">請先選一個招式。</div></div>;
  }

  const unit = mech.investment.kind === 'sp' ? 'SP' : '努力';

  return (
    <div className="panel">
      <h2>計算結果</h2>

      {result && !result.ok && (
        <>
          <div className="result-sub">{result.reason}</div>
          {result.warnings.length > 0 && <Warnings list={result.warnings} />}
        </>
      )}

      {result?.ok && (
        <>
          <div className="result-main">
            {result.minPercent.toFixed(1)}% – {result.maxPercent.toFixed(1)}%
          </div>
          <div className="result-sub mono">
            {result.min} – {result.max} / {result.defenderHp}　·　{effectivenessLabel(result.effectiveness)}
          </div>
          {result.hits > 1 && result.perHit && (
            <div className="result-sub mono">
              {result.hits} 下 × 每下 {result.perHit.min} – {result.perHit.max}
            </div>
          )}

          <div className="bar">
            <i className="max" style={{ width: `${Math.min(100, result.maxPercent)}%` }} />
            <i className="min" style={{ width: `${Math.min(100, result.minPercent)}%` }} />
          </div>

          {ko && <div className="ko-text">{ko.text}</div>}

          <div className="rolls">
            {result.rolls.map((r, i) => <span key={i} className="mono">{r}</span>)}
          </div>
          {result.min !== result.max && (
            <div className="note">16 段隨機數（85% – 100%），每段機率相同。</div>
          )}

          {result.defenderResidual !== 0 && (
            <div className="note">
              已計入守方每回合{result.defenderResidual > 0 ? `扣 ${result.defenderResidual}` : `回 ${-result.defenderResidual}`} HP。
            </div>
          )}

          {result.notes.map((n, i) => <div className="note" key={i}>· {n}</div>)}
          {result.warnings.length > 0 && <Warnings list={result.warnings} />}
        </>
      )}

      {/* 配點建議 */}
      {suggestion && (
        <div style={{ marginTop: 14 }}>
          <h2>配點建議</h2>

          <div className="small muted">守方要穩定吃下這一發（連最大隨機數都打不死）</div>
          {suggestion.survive.solutions.length > 0 ? (
            suggestion.survive.solutions.map((s, i) => (
              <div className="solution" key={i}>
                {i === 0 && <b>最省：</b>}
                {describeBulkSolution(s, mech)}
              </div>
            ))
          ) : (
            <div className="solution muted">
              {suggestion.survive.impossible.length > 0
                ? `就算把 HP／防禦／特防全部點滿也撐不住 ${suggestion.survive.impossible.join('、')}。`
                : '目前的配置已經撐得住，不需要額外投資。'}
            </div>
          )}

          <div className="small muted" style={{ marginTop: 10 }}>
            攻方要穩定一刀帶走（連最小隨機數都打得死）
          </div>
          {suggestion.kill.solution ? (
            <div className="solution">
              <b>{STAT_LABELS[suggestion.kill.solution.stat]} {suggestion.kill.solution.invest} {unit}</b>
              {suggestion.kill.solution.invest === 0 && '（不用投資就一刀）'}
            </div>
          ) : (
            <div className="solution muted">把該項點滿也無法穩定一刀。</div>
          )}
        </div>
      )}
    </div>
  );
}

function Warnings({ list }: { list: { type: string; source: string }[] }) {
  const unique = Array.from(new Map(list.map((w) => [`${w.source}|${w.type}`, w])).values());
  return (
    <div className="alert warn">
      <span>⚠</span>
      <div>
        下列效果這版 App 還不認得，傷害已照基礎公式算出，但可能不準：
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
          {unique.map((w, i) => <li key={i}>{w.source}（{w.type}）</li>)}
        </ul>
      </div>
    </div>
  );
}
