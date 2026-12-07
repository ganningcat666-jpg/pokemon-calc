/** 儲存配置：把常用的攻方／守方配置存起來，下次一鍵叫出來。 */

import type { SideBuild } from '../engine/damage';
import type { StatKey } from './types';

const KEY = 'pokecalc.saved';

export interface SavedBuild {
  id: string;
  name: string;
  regulationId: string;
  build: SideBuild;
  savedAt: string;
}

function read(): SavedBuild[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedBuild[];
  } catch {
    return [];
  }
}

function write(list: SavedBuild[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* 忽略 */
  }
}

export function listSaved(regulationId?: string): SavedBuild[] {
  const all = read();
  return regulationId ? all.filter((s) => s.regulationId === regulationId) : all;
}

export function saveBuild(name: string, regulationId: string, build: SideBuild): SavedBuild {
  const entry: SavedBuild = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || '未命名配置',
    regulationId,
    build: structuredClone(build),
    savedAt: new Date().toISOString(),
  };
  write([entry, ...read()]);
  return entry;
}

export function deleteSaved(id: string): void {
  write(read().filter((s) => s.id !== id));
}

export const ZERO_STATS: Record<StatKey, number> = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

export function emptyBuild(speciesId: string, level: number, maxIv: number, natureId: string): SideBuild {
  return {
    speciesId,
    level,
    natureId,
    ivs: { hp: maxIv, atk: maxIv, def: maxIv, spa: maxIv, spd: maxIv, spe: maxIv },
    invest: { ...ZERO_STATS },
    abilityId: null,
    itemId: null,
    boosts: { ...ZERO_STATS },
    status: 'none',
    hpPercent: 1,
    teraActive: false,
    teraType: null,
  };
}
