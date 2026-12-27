/** Enlace a otra entrada: título de página y nombre inglés de la lengua. */
export type WordRef = { word: string; lang: string };

export type Inline = { t: string; i?: boolean; b?: boolean; ref?: WordRef };

/** Un término del árbol. `parents` son sus antepasados directos. */
export type TreeNode = {
  lang: string;
  term: string;
  tr?: string;
  gloss?: string;
  /** Relación con el término que desciende de él (préstamo, derivado…). */
  label?: string;
  ref?: WordRef;
  parents: TreeNode[];
};

export type Sense = { level: number; text: Inline[] };
export type PosBlock = { pos: string; senses: Sense[] };

export type Etymology = {
  title: string;
  text: Inline[][];
  tree?: TreeNode;
  /** 'text' = cadena deducida de la redacción, no un árbol de Wiktionary. */
  treeSource?: 'wiktionary' | 'text';
  pos: PosBlock[];
};

export type Edition = {
  site: 'en' | 'es';
  etymologies: Etymology[];
  descendants: Sense[];
};

export type Entry = {
  word: string;
  lang: string;
  en?: Edition;
  es?: Edition;
  /** Otras lenguas que tienen entrada en la misma página. */
  otherLangs: string[];
};
