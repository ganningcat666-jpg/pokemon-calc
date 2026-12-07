/**
 * 把全圖鑑別名表對應到目前賽制裡的寶可夢。
 *
 * 別名表的鍵是 PokéAPI 的 species identifier（zacian、necrozma、indeedee），
 * 但我們的資料用的是「含形態」的 id（zaciancrowned、necrozmaduskmane、indeedeef）。
 * 所以用最長前綴比對：zaciancrowned → zacian，而 mewtwo 不會被 mew 搶走。
 */

import type { AliasEntry, AliasTable } from './types';

const REGION_LABEL: Record<string, string> = {
  cn: '中國大陸',
  tw: '台灣',
  hk: '香港',
  zh_nin: '任天堂官方',
  manual: '民間',
};

export interface ResolvedAliases {
  /** 這隻可以用來搜尋的所有別名 */
  aliases: string[];
  /** 別名 → 來源說明（「香港舊譯」「民間」「自訂」） */
  sources: Record<string, string>;
}

/** 依 id 長度由長到短排序，確保最長前綴優先命中。 */
function sortedKeys(table: AliasTable): string[] {
  return Object.keys(table.entries).sort((a, b) => b.length - a.length);
}

function entryFor(table: AliasTable, keys: string[], speciesId: string): AliasEntry | undefined {
  if (table.entries[speciesId]) return table.entries[speciesId];
  const key = keys.find((k) => speciesId.startsWith(k));
  return key ? table.entries[key] : undefined;
}

/**
 * 產生 speciesId → 別名與來源。
 * custom 是使用者自訂別名，會疊在內建別名之上。
 */
export function resolveAliases(
  table: AliasTable | null,
  speciesIds: string[],
  custom: Record<string, string[]> = {}
): Record<string, ResolvedAliases> {
  const out: Record<string, ResolvedAliases> = {};
  const keys = table ? sortedKeys(table) : [];

  for (const id of speciesIds) {
    const aliases: string[] = [];
    const sources: Record<string, string> = {};
    const push = (name: string, source: string) => {
      const t = name?.trim();
      if (!t) return;
      if (!aliases.includes(t)) aliases.push(t);
      // 先寫入的來源優先（地區舊譯比「其他名稱」具體）
      if (!sources[t]) sources[t] = source;
    };

    const entry = table ? entryFor(table, keys, id) : undefined;
    if (entry) {
      for (const [region, list] of Object.entries(entry.regions ?? {})) {
        for (const name of list ?? []) push(name, `${REGION_LABEL[region] ?? region}譯名`);
      }
      for (const name of entry.manual ?? []) push(name, '民間通稱');
      for (const name of entry.aliases) push(name, '其他名稱');
    }

    for (const name of custom[id] ?? []) push(name, '自訂');

    out[id] = { aliases, sources };
  }

  return out;
}

export { REGION_LABEL };
