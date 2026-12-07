/**
 * 使用者本地覆寫 —— 最後一道保險。
 *
 * 官方補丁當天上游資料還沒更新、你也來不及發布時，使用者可以自己改一筆
 * 「這招威力改成 90」。比賽當天沒人等得了開發者。
 *
 * 每筆覆寫都記著「建立時的 dataVersion」，等官方資料版本追上去之後自動失效，
 * 避免使用者手上留著一堆過期的私改值卻不自知。
 */

import type { Item, Move, RegulationData, Species } from './types';

const KEY = 'pokecalc.overrides';

export type OverrideKind = 'moves' | 'items' | 'pokemon';

export interface OverrideEntry {
  kind: OverrideKind;
  id: string;
  /** 只放要蓋掉的欄位，例如 { power: 90 } */
  patch: Record<string, unknown>;
  createdAt: string;
  /** 建立當下的資料版本；資料版本變新就自動失效 */
  basedOnDataVersion: string;
  note?: string;
}

type Store = Record<string, OverrideEntry[]>; // regId -> entries

function read(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

function write(store: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* 容量滿就算了，不中斷使用 */
  }
}

export function listOverrides(regId: string): OverrideEntry[] {
  return read()[regId] ?? [];
}

export function addOverride(regId: string, entry: Omit<OverrideEntry, 'createdAt'>): void {
  const store = read();
  const list = (store[regId] ?? []).filter((e) => !(e.kind === entry.kind && e.id === entry.id));
  list.push({ ...entry, createdAt: new Date().toISOString() });
  store[regId] = list;
  write(store);
}

export function removeOverride(regId: string, kind: OverrideKind, id: string): void {
  const store = read();
  store[regId] = (store[regId] ?? []).filter((e) => !(e.kind === kind && e.id === id));
  write(store);
}

export function clearOverrides(regId: string): void {
  const store = read();
  delete store[regId];
  write(store);
}

export interface AppliedOverrides {
  data: RegulationData;
  /** 實際套用的覆寫（供 UI 標示「此數值已被你手動修改」） */
  applied: OverrideEntry[];
  /** 因資料已更新而自動失效的覆寫 */
  expired: OverrideEntry[];
}

/** 把本地覆寫疊到資料上。不會改動原物件。 */
export function applyOverrides(data: RegulationData, currentDataVersion: string): AppliedOverrides {
  const entries = listOverrides(data.id);
  if (entries.length === 0) return { data, applied: [], expired: [] };

  const applied: OverrideEntry[] = [];
  const expired: OverrideEntry[] = [];
  for (const e of entries) {
    if (e.basedOnDataVersion !== currentDataVersion) expired.push(e);
    else applied.push(e);
  }

  if (applied.length === 0) return { data, applied, expired };

  const patchList = <T extends { id: string }>(list: T[], kind: OverrideKind): T[] => {
    const relevant = applied.filter((e) => e.kind === kind);
    if (relevant.length === 0) return list;
    return list.map((entry) => {
      const o = relevant.find((e) => e.id === entry.id);
      return o ? ({ ...entry, ...o.patch } as T) : entry;
    });
  };

  const next: RegulationData = {
    ...data,
    moves: patchList<Move>(data.moves, 'moves'),
    items: patchList<Item>(data.items, 'items'),
    pokemon: patchList<Species>(data.pokemon, 'pokemon'),
  };

  return { data: next, applied, expired };
}

/** 清掉所有已失效的覆寫。 */
export function pruneExpired(regId: string, currentDataVersion: string): number {
  const store = read();
  const before = store[regId]?.length ?? 0;
  store[regId] = (store[regId] ?? []).filter((e) => e.basedOnDataVersion === currentDataVersion);
  write(store);
  return before - (store[regId]?.length ?? 0);
}
