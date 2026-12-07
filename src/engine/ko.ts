/**
 * 擊倒機率。
 *
 * 不是只看「最大隨機數有沒有超過 HP」，而是把 16 段隨機數當成等機率分布，
 * 逐回合做卷積，並且把回合末殘傷（剩飯回血、太陽之力自傷、沙暴…）、
 * 氣勢披帶、文柚果一起算進去 —— 這些常常會把「87% 兩刀」變成「100% 兩刀」
 * 或反過來，實戰差很多。
 */

export interface KoInput {
  rolls: number[];
  /** 守方最大 HP */
  maxHp: number;
  /** 守方目前 HP */
  currentHp: number;
  /** 守方每回合殘傷：正值扣血、負值回血 */
  residualPerTurn: number;
  maxTurns?: number;
  /** 氣勢披帶：滿血時必定留 1 */
  focusSash?: boolean;
  /** 文柚果之類的瀕死回復 */
  pinchHeal?: { fraction: number; threshold: number } | null;
}

export interface KoResult {
  /** 第 n 回合（含以前）擊倒的累積機率 */
  cumulative: number[];
  /** 第一個 100% 擊倒的回合數，沒有就是 null */
  guaranteedTurn: number | null;
  text: string;
}

const MAX_TURNS_DEFAULT = 5;

// 卷積會累積浮點誤差（16^5 條分支），用 1e-6 當「等於 1」的判定，
// 否則 99.99999% 會被當成「不確定」，文字就會變成「5 刀內 100.0%」這種廢話。
const EPS = 1e-6;

export function koChance(input: KoInput): KoResult {
  const {
    rolls, maxHp, currentHp, residualPerTurn,
    maxTurns = MAX_TURNS_DEFAULT, focusSash = false, pinchHeal = null,
  } = input;

  if (rolls.length === 0 || currentHp <= 0) {
    return { cumulative: [], guaranteedTurn: null, text: '—' };
  }

  // 狀態 key：`剩餘HP|果實是否用過`
  let dist = new Map<string, number>([[`${currentHp}|0`, 1]]);
  let koProb = 0;
  const cumulative: number[] = [];
  const p1 = 1 / rolls.length;

  for (let turn = 1; turn <= maxTurns; turn++) {
    const next = new Map<string, number>();

    for (const [key, prob] of dist) {
      const [hpStr, usedStr] = key.split('|');
      const hpLeft = Number(hpStr);
      const berryUsed = usedStr === '1';

      for (const dmg of rolls) {
        const branch = prob * p1;
        let after = hpLeft - dmg;
        let used = berryUsed;

        // 氣勢披帶只在滿血時擋
        if (focusSash && hpLeft === maxHp && after <= 0) after = 1;

        if (after <= 0) { koProb += branch; continue; }

        // 瀕死回復果實
        if (pinchHeal && !used && after <= maxHp * pinchHeal.threshold) {
          after = Math.min(maxHp, after + Math.floor(maxHp * pinchHeal.fraction));
          used = true;
        }

        // 回合末殘傷
        after -= residualPerTurn;
        if (after <= 0) { koProb += branch; continue; }
        if (after > maxHp) after = maxHp;

        const nk = `${after}|${used ? 1 : 0}`;
        next.set(nk, (next.get(nk) ?? 0) + branch);
      }
    }

    cumulative.push(koProb);
    dist = next;
    if (koProb >= 1 - EPS) break;
  }

  const guaranteedTurn = cumulative.findIndex((c) => c >= 1 - EPS);
  return {
    cumulative,
    guaranteedTurn: guaranteedTurn === -1 ? null : guaranteedTurn + 1,
    text: describe(cumulative, guaranteedTurn === -1 ? null : guaranteedTurn + 1),
  };
}

function pct(v: number): string {
  if (v >= 1 - EPS) return '100%';
  if (v <= EPS) return '0%';
  return `${(v * 100).toFixed(1)}%`;
}

function describe(cumulative: number[], guaranteed: number | null): string {
  if (cumulative.length === 0) return '—';

  if (guaranteed === 1) return '確定一刀';

  const parts: string[] = [];
  if (cumulative[0] > EPS) parts.push(`一刀 ${pct(cumulative[0])}`);

  if (guaranteed !== null) {
    parts.push(`確定 ${guaranteed} 刀`);
  } else {
    const last = cumulative[cumulative.length - 1];
    parts.push(`${cumulative.length} 刀內 ${pct(last)}`);
  }

  // 中間回合的機率值（例如兩刀 87.5%）也補上，實戰最常看這個
  for (let i = 1; i < cumulative.length; i++) {
    const turn = i + 1;
    if (guaranteed !== null && turn >= guaranteed) break;
    if (cumulative[i] > EPS && cumulative[i] < 1 - EPS) {
      parts.splice(parts.length - 1, 0, `${turn} 刀 ${pct(cumulative[i])}`);
    }
  }

  return parts.join('、');
}

/** 「確定能撐下來嗎」：最大隨機數都打不死才算穩。 */
export function survivesGuaranteed(rolls: number[], currentHp: number): boolean {
  if (rolls.length === 0) return true;
  return rolls[rolls.length - 1] < currentHp;
}

/** 「確定能打死嗎」：最小隨機數都能打死才算穩。 */
export function killsGuaranteed(rolls: number[], currentHp: number): boolean {
  if (rolls.length === 0) return false;
  return rolls[0] >= currentHp;
}
