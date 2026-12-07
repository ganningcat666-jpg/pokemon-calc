/**
 * 使用者自訂別名。
 *
 * 內建的別名表（官方名、各地區舊譯、民間譯名）永遠蓋不完每個人的習慣叫法，
 * 所以讓使用者自己加：在寶可夢卡片上按「＋ 自訂別名」，之後搜尋框打那個詞
 * 就找得到，注音與模糊比對一樣有效。
 *
 * 只存在本機 localStorage，不上傳。資料更新不會動到它。
 */

import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'pokecalc.customAliases';
const MAX_LENGTH = 24;
const MAX_PER_SPECIES = 12;

export interface CustomAlias {
  id: string;
  speciesId: string;
  alias: string;
  createdAt: string;
}

// --- 極簡的外部 store，讓 React 元件能即時反映新增／刪除 ---

const listeners = new Set<() => void>();
let snapshot: CustomAlias[] | null = null;

function read(): CustomAlias[] {
  if (snapshot) return snapshot;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as CustomAlias[];
    snapshot = Array.isArray(raw) ? raw : [];
  } catch {
    snapshot = [];
  }
  return snapshot;
}

function write(list: CustomAlias[]): void {
  snapshot = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* 容量滿就只留在記憶體，不中斷使用 */
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// --- 公開 API ---

export function listCustomAliases(speciesId?: string): CustomAlias[] {
  const all = read();
  return speciesId ? all.filter((a) => a.speciesId === speciesId) : all;
}

/** 以 speciesId 分組，給搜尋索引用。 */
export function customAliasMap(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of read()) (out[a.speciesId] ??= []).push(a.alias);
  return out;
}

export type AddResult = { ok: true } | { ok: false; reason: string };

export function addCustomAlias(speciesId: string, raw: string): AddResult {
  const alias = raw.trim();
  if (!alias) return { ok: false, reason: '別名不能是空的。' };
  if (alias.length > MAX_LENGTH) return { ok: false, reason: `別名最長 ${MAX_LENGTH} 個字。` };

  const all = read();
  const mine = all.filter((a) => a.speciesId === speciesId);
  if (mine.length >= MAX_PER_SPECIES) {
    return { ok: false, reason: `一隻最多 ${MAX_PER_SPECIES} 個自訂別名。` };
  }
  if (mine.some((a) => a.alias.toLowerCase() === alias.toLowerCase())) {
    return { ok: false, reason: '這個別名已經加過了。' };
  }
  // 別名撞到別隻只是會讓兩隻都搜得到，不算錯，但提醒一下比較好
  const clash = all.find(
    (a) => a.alias.toLowerCase() === alias.toLowerCase() && a.speciesId !== speciesId
  );

  write([
    ...all,
    {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      speciesId,
      alias,
      createdAt: new Date().toISOString(),
    },
  ]);

  return clash
    ? { ok: false, reason: `已新增，但這個別名也屬於另一隻寶可夢，搜尋時兩隻都會出現。` }
    : { ok: true };
}

export function removeCustomAlias(id: string): void {
  write(read().filter((a) => a.id !== id));
}

export function clearCustomAliases(speciesId?: string): void {
  write(speciesId ? read().filter((a) => a.speciesId !== speciesId) : []);
}

/** React hook：訂閱自訂別名，有變動就重新渲染。 */
export function useCustomAliases(speciesId?: string): CustomAlias[] {
  const getSnapshot = useCallback(() => read(), []);
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return speciesId ? all.filter((a) => a.speciesId === speciesId) : all;
}
