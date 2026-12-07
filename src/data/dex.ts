// 把一份 RegulationData 包成查詢用的索引。

import type { Ability, Item, Move, Nature, RegulationData, Species, TypeKey } from './types';

export interface Dex {
  data: RegulationData;
  species: Map<string, Species>;
  moves: Map<string, Move>;
  items: Map<string, Item>;
  abilities: Map<string, Ability>;
  natures: Map<string, Nature>;
  /** 屬性相剋倍率（單一防守屬性） */
  effectiveness: (moveType: TypeKey, defType: TypeKey) => number;
}

const index = <T extends { id: string }>(list: T[]): Map<string, T> =>
  new Map(list.map((e) => [e.id, e]));

export function buildDex(data: RegulationData): Dex {
  return {
    data,
    species: index(data.pokemon),
    moves: index(data.moves),
    items: index(data.items),
    abilities: index(data.abilities),
    natures: new Map(data.natures.map((n) => [n.id, n])),
    effectiveness: (moveType, defType) => data.typeChart[moveType]?.[defType] ?? 1,
  };
}

/** 對一組防守屬性的總倍率。 */
export function typeEffectiveness(dex: Dex, moveType: TypeKey, defTypes: TypeKey[]): number {
  return defTypes.reduce((acc, t) => acc * dex.effectiveness(moveType, t), 1);
}
