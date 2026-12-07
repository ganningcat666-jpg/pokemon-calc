/**
 * 模糊搜尋：繁中、簡中、注音、英文、日文、韓文、舊譯名、民間譯名、自訂別名都能命中。
 *
 * 注音有兩種輸入方式：
 *   - 直接打注音符號「ㄆㄣㄏㄨㄛ」→ 噴火龍
 *   - 用注音鍵盤的英數鍵位「qp cji」→ 先轉成注音再比對
 *
 * 注音對照表來自資料（zhuyin.json，兩萬多字），不是寫死在程式裡，
 * 所以使用者自訂的別名不管用了什麼字，注音搜尋一樣有效。
 */

import type { Named } from '../data/types';

export interface SearchContext {
  /** 字 → 注音 */
  zhuyin: Record<string, string>;
  /** 注音鍵盤鍵位 → 注音符號 */
  keyboardToZhuyin: Record<string, string>;
}

interface AliasForm {
  text: string;
  lower: string;
  zhuyin: string;
}

export interface IndexedEntry<T extends Named> {
  item: T;
  zh: string;
  zhZhuyin: string;
  en: string;
  aliases: AliasForm[];
}

export interface SearchIndex<T extends Named> {
  entries: IndexedEntry<T>[];
  ctx: SearchContext;
}

export interface SearchHit<T extends Named> {
  item: T;
  /** 是靠哪個別名命中的；用主名稱命中時為 null */
  matchedAlias: string | null;
}

/** 把一串中文逐字查表拼成注音串；查不到的字略過。 */
export function toZhuyin(text: string, map: Record<string, string>): string {
  let out = '';
  for (const ch of text) out += map[ch] ?? '';
  return out;
}

/** 把注音鍵盤的英數鍵位轉成注音符號。 */
export function keysToZhuyin(input: string, map: Record<string, string>): string {
  let out = '';
  for (const ch of input.toLowerCase()) {
    if (ch === ' ') continue;
    const z = map[ch];
    if (!z) return ''; // 有任一個鍵不是注音鍵位就放棄，交給其他比對方式
    out += z;
  }
  return out;
}

export function buildSearchIndex<T extends Named>(
  items: T[],
  ctx: SearchContext,
  extraAliases: Record<string, string[]> = {}
): SearchIndex<T> {
  return {
    ctx,
    entries: items.map((item) => {
      const seen = new Set<string>();
      const aliases: AliasForm[] = [];
      for (const raw of [...(item.aliases ?? []), ...(extraAliases[item.id] ?? [])]) {
        const text = raw?.trim();
        if (!text || text === item.name.zhHant) continue;
        const lower = text.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        aliases.push({ text, lower, zhuyin: toZhuyin(text, ctx.zhuyin) });
      }
      return {
        item,
        zh: item.name.zhHant,
        zhZhuyin: toZhuyin(item.name.zhHant, ctx.zhuyin),
        en: item.name.en.toLowerCase(),
        aliases,
      };
    }),
  };
}

const RECENT_KEY = (kind: string) => `pokecalc.recent.${kind}`;

export function getRecent(kind: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY(kind)) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function pushRecent(kind: string, id: string, max = 8): void {
  try {
    const list = [id, ...getRecent(kind).filter((x) => x !== id)].slice(0, max);
    localStorage.setItem(RECENT_KEY(kind), JSON.stringify(list));
  } catch {
    /* 忽略 */
  }
}

/**
 * 分數越高越前面。主名稱優先於別名，完全相符優先於開頭相符。
 * 回傳命中的別名，讓 UI 可以標示「以『比卡超』命中」。
 */
function scoreEntry<T extends Named>(
  e: IndexedEntry<T>, q: string, zhuyinQuery: string
): { score: number; alias: string | null } {
  let best = 0;
  let alias: string | null = null;
  const bump = (v: number, a: string | null) => {
    if (v > best) { best = v; alias = a; }
  };

  if (e.zh === q) bump(100, null);
  else if (e.zh.startsWith(q)) bump(85, null);
  else if (e.zh.includes(q)) bump(65, null);

  if (e.en === q) bump(95, null);
  else if (e.en.startsWith(q)) bump(80, null);
  else if (e.en.includes(q)) bump(60, null);

  if (zhuyinQuery && e.zhZhuyin) {
    if (e.zhZhuyin === zhuyinQuery) bump(90, null);
    else if (e.zhZhuyin.startsWith(zhuyinQuery)) bump(82, null);
    else if (e.zhZhuyin.includes(zhuyinQuery)) bump(52, null);
  }

  for (const a of e.aliases) {
    if (a.lower === q) bump(93, a.text);
    else if (a.lower.startsWith(q)) bump(78, a.text);
    else if (a.lower.includes(q)) bump(58, a.text);

    if (zhuyinQuery && a.zhuyin) {
      if (a.zhuyin === zhuyinQuery) bump(86, a.text);
      else if (a.zhuyin.startsWith(zhuyinQuery)) bump(74, a.text);
      else if (a.zhuyin.includes(zhuyinQuery)) bump(48, a.text);
    }
  }

  return { score: best, alias };
}

export function search<T extends Named>(
  index: SearchIndex<T>, query: string, limit = 20, recentKind?: string
): SearchHit<T>[] {
  const q = query.trim().toLowerCase();

  if (!q) {
    // 空字串：先給最近使用，再給其餘
    const recent = recentKind ? getRecent(recentKind) : [];
    const recentItems = recent
      .map((id) => index.entries.find((e) => e.item.id === id)?.item)
      .filter((x): x is T => !!x);
    const rest = index.entries
      .filter((e) => !recent.includes(e.item.id))
      .map((e) => e.item);
    return [...recentItems, ...rest].slice(0, limit).map((item) => ({ item, matchedAlias: null }));
  }

  // 注音查詢可能是注音符號本身，也可能是注音鍵盤的鍵位
  const zhuyinQuery = /[ㄅ-ㄩ]/.test(q)
    ? q
    : keysToZhuyin(q, index.ctx.keyboardToZhuyin);

  const scored: { item: T; score: number; alias: string | null }[] = [];
  for (const e of index.entries) {
    const { score, alias } = scoreEntry(e, q, zhuyinQuery);
    if (score > 0) scored.push({ item: e.item, score, alias });
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.zhHant.localeCompare(b.item.name.zhHant));
  return scored.slice(0, limit).map((s) => ({ item: s.item, matchedAlias: s.alias }));
}
