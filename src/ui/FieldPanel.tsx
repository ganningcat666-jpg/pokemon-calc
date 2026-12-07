import type { Dex } from '../data/dex';
import type { Terrain, Weather } from '../data/types';
import type { FieldState } from '../engine/damage';

const WEATHERS: { value: Weather; label: string }[] = [
  { value: 'none', label: '無天氣' },
  { value: 'sun', label: '大晴天' },
  { value: 'rain', label: '下雨' },
  { value: 'sand', label: '沙暴' },
  { value: 'snow', label: '下雪' },
];

const TERRAINS: { value: Terrain; label: string }[] = [
  { value: 'none', label: '無場地' },
  { value: 'electric', label: '電氣場地' },
  { value: 'grassy', label: '青草場地' },
  { value: 'psychic', label: '精神場地' },
  { value: 'misty', label: '薄霧場地' },
];

interface Props {
  dex: Dex;
  field: FieldState;
  onChange: (f: FieldState) => void;
}

export function FieldPanel({ dex, field, onChange }: Props) {
  const patch = (p: Partial<FieldState>) => onChange({ ...field, ...p });
  const mech = dex.data.mechanics;

  return (
    <div className="panel">
      <h2>場上狀況</h2>

      <div className="chips">
        <button
          type="button" className="chip" data-on={field.format === 'single'}
          onClick={() => patch({ format: 'single', targetCount: 1 })}
        >單打</button>
        <button
          type="button" className="chip" data-on={field.format === 'double'}
          onClick={() => patch({ format: 'double' })}
        >雙打</button>
        {field.format === 'double' && (
          <button
            type="button" className="chip" data-on={field.targetCount === 2}
            onClick={() => patch({ targetCount: field.targetCount === 2 ? 1 : 2 })}
          >
            擴散打 2 隻（×{mech.spreadMultiplier}）
          </button>
        )}
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <label className="field">
          天氣
          <select value={field.weather} onChange={(e) => patch({ weather: e.target.value as Weather })}>
            {WEATHERS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        </label>
        <label className="field">
          場地
          <select value={field.terrain} onChange={(e) => patch({ terrain: e.target.value as Terrain })}>
            {TERRAINS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </div>

      <div className="chips" style={{ marginTop: 8 }}>
        <button type="button" className="chip" data-on={field.reflect} onClick={() => patch({ reflect: !field.reflect })}>
          反射壁
        </button>
        <button type="button" className="chip" data-on={field.lightScreen} onClick={() => patch({ lightScreen: !field.lightScreen })}>
          光牆
        </button>
        <button
          type="button" className="chip" data-on={field.attackerWasHit}
          onClick={() => patch({ attackerWasHit: !field.attackerWasHit })}
          title="報復、雪崩在本回合已被攻擊時威力加倍"
        >
          攻方已被打過
        </button>
        <button type="button" className="chip" data-on={field.crit} onClick={() => patch({ crit: !field.crit })}>
          擊中要害（×{mech.critMultiplier}）
        </button>
      </div>
    </div>
  );
}
