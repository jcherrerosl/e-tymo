import { parse, HTMLElement, Node, TextNode } from 'node-html-parser';
import { langCode, langFromCode, langFromEs } from './languages';
import type { Edition, Etymology, Inline, PosBlock, Sense, TreeNode, WordRef } from './types';

type Site = 'en' | 'es';
type Ctx = { site: Site; lang: string };

const SKIP_CLASS =
  /\b(etytree|NavFrame|interproject-box|interProject|thumb|mw-ref|reference|noprint|etymonid|mw-empty-elt|h-usage-example|h-quotation|citation-whole|nyms|maintenance-line|sister-project|mw-editsection)\b/;
const SKIP_TAG = new Set(['STYLE', 'LINK', 'META', 'SCRIPT', 'FIGURE', 'TABLE', 'RT', 'RP']);
const NOT_POS =
  /^(pronunciation|alternative|derived|related|see also|further|references|anagrams|descendants|usage|synonyms|antonyms|translations|declension|conjugation|inflection|coordinate|collocations|trivia|notes|mutation|hyponyms|hypernyms|statistics|gallery|quotations|glyph|description|locuciones|refranes|información|véase|traducciones|referencias|pronunciación|conjugación|declinación|descendientes)/i;
// Encabezados que pueden ser destino de un enlace sin ser una lengua.
const NOT_LANG = /^(Etymology|Etimolog|Pronunciation|Noun|Verb|Adjective|Adverb|Proper_noun|Suffix|Prefix|Usage)/;

const isEl = (n: Node): n is HTMLElement => n instanceof HTMLElement;
const cls = (e: HTMLElement) => e.getAttribute('class') ?? '';
const squash = (s: string) => s.replace(/[\u200e\u200f]/g, '').replace(/\s+/g, ' ');
const plain = (e: HTMLElement | null | undefined) => (e ? squash(textOf(e)).trim() : '');

function textOf(n: Node): string {
  if (n instanceof TextNode) return n.text;
  if (!isEl(n) || SKIP_TAG.has(n.tagName)) return '';
  return n.childNodes.map(textOf).join('');
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Convierte un enlace interno en referencia; los rojos y los de ayuda se descartan. */
export function parseHref(href: string | undefined, ctx: Ctx): WordRef | undefined {
  if (!href?.startsWith('./') || /[?&]redlink=1/.test(href)) return;
  const [rawTitle, rawFrag = ''] = href.slice(2).split('#');
  const title = decode(rawTitle).replace(/_/g, ' ');
  const recon = title.match(/^Reconstruction:([^/]+)\/.+/);
  if (recon) return { word: title, lang: recon[1] };
  if (/^[^\s:]+:\S/.test(title)) return; // Appendix:, Category:, Apéndice:…
  const frag = decode(rawFrag).split(':')[0];
  if (NOT_LANG.test(frag)) return { word: title, lang: ctx.lang };
  const name = frag.replace(/_/g, ' ');
  if (ctx.site === 'en') return { word: title, lang: name || 'English' };
  return { word: title, lang: (name && langFromEs(name)) || (name ? ctx.lang : 'Spanish') };
}

function inlineOf(nodes: Node[], ctx: Ctx, skipTags: string[] = []): Inline[] {
  const out: Inline[] = [];
  const walk = (n: Node, s: Omit<Inline, 't'>) => {
    if (n instanceof TextNode) {
      if (n.text) out.push({ t: n.text, ...s });
      return;
    }
    if (!isEl(n)) return;
    if (SKIP_TAG.has(n.tagName) || skipTags.includes(n.tagName) || SKIP_CLASS.test(cls(n))) return;
    const st = { ...s };
    if (n.tagName === 'I' || n.tagName === 'EM') st.i = true;
    if (n.tagName === 'B' || n.tagName === 'STRONG') st.b = true;
    if (n.tagName === 'A') {
      const ref = parseHref(n.getAttribute('href'), ctx);
      if (ref) st.ref = ref;
    }
    n.childNodes.forEach((c) => walk(c, st));
  };
  nodes.forEach((n) => walk(n, {}));

  const merged: Inline[] = [];
  for (const r of out) {
    const last = merged[merged.length - 1];
    let t = squash(r.t);
    if ((!last || last.t.endsWith(' ')) && t.startsWith(' ')) t = t.slice(1);
    if (!t) continue;
    if (last && last.i === r.i && last.b === r.b && last.ref?.word === r.ref?.word && last.ref?.lang === r.ref?.lang)
      last.t += t;
    else merged.push({ ...r, t });
  }
  if (merged.length) {
    const last = merged[merged.length - 1];
    last.t = last.t.trimEnd();
    if (!last.t) merged.pop();
  }
  return merged;
}

export const inlineText = (r: Inline[]) => r.map((x) => x.t).join('');

/* ---------- Árbol ---------- */

const RELATIONS: [RegExp, string][] = [
  [/semantic loan/i, 'préstamo semántico'],
  [/calque|loan translation/i, 'calco'],
  [/learned/i, 'cultismo'],
  [/borrow|loan/i, 'préstamo'],
  [/inherit/i, 'heredado'],
  [/derived/i, 'derivado'],
  [/blend/i, 'cruce'],
  [/back-?formation/i, 'derivación regresiva'],
  [/clipping/i, 'acortamiento'],
  [/onomatop/i, 'onomatopeya'],
  [/uncertain|possibly|perhaps/i, 'dudoso'],
];

function termParts(el: HTMLElement, ctx: Ctx) {
  const mention = el.querySelector('.mention') ?? el.querySelector('[lang]') ?? el;
  const a = mention.querySelector('a') ?? el.querySelector('a');
  const gloss = plain(el.querySelector('.mention-gloss')) || undefined;
  return {
    term: plain(mention),
    tr: plain(el.querySelector('.tr')) || undefined,
    gloss,
    ref: parseHref(a?.getAttribute('href'), ctx),
  };
}

/** Cada columna va de lo más antiguo (arriba) a lo más moderno (abajo). */
function parseColumn(col: HTMLElement, ctx: Ctx): TreeNode[] {
  let above: TreeNode[] = [];
  for (const c of col.childNodes) {
    if (!isEl(c)) continue;
    const k = cls(c).split(/\s+/);
    if (k.includes('etytree-branch-group')) {
      above = c.childNodes
        .filter(isEl)
        .filter((b) => cls(b).split(/\s+/).includes('etytree-branch'))
        .flatMap((b) => parseColumn(b, ctx));
    } else if (k.includes('etytree-block')) {
      const labelEl = c.querySelector('.etytree-label');
      const raw = labelEl ? `${labelEl.querySelector('abbr')?.getAttribute('title') ?? ''} ${plain(labelEl)}` : '';
      const label = raw ? (RELATIONS.find(([re]) => re.test(raw))?.[1] ?? plain(labelEl)) : undefined;
      const node: TreeNode = {
        lang: plain(c.querySelector('.etyl')),
        ...termParts(c.querySelector('.etytree-term') ?? c, ctx),
        label,
        parents: above,
      };
      above = [node];
    }
  }
  return above;
}

function parseTree(root: HTMLElement, ctx: Ctx): TreeNode | undefined {
  const body = root.querySelector('.etytree-body');
  const top = body && parseColumn(body, ctx);
  return top?.length === 1 && top[0].parents.length ? top[0] : undefined;
}

// Solo si el párrafo empieza contando el origen, no un comentario sobre un sentido.
const OPENING =
  /^\s*(an?\s+)?((ultimately|probably|possibly|perhaps|partly)\s+)?((semi-)?learned|inherited|borrow(ed|ing)|derived|derivation|from)\b.*\b(from|of)\b|^\s*from\b/i;

/**
 * Sin árbol, se sigue la cadena «from X a, from Y b» de la redacción inglesa.
 * Se corta en cuanto el texto deja de describir la línea directa.
 */
function chainFromText(p: HTMLElement, word: string, ctx: Ctx): TreeNode | undefined {
  type Tok = { kind: 'text'; v: string } | { kind: 'lang'; v: string } | { kind: 'term'; el: HTMLElement }
    | { kind: 'gloss'; v: string }
    | { kind: 'tr'; v: string };
  const toks: Tok[] = [];
  const walk = (n: Node) => {
    if (n instanceof TextNode) return void toks.push({ kind: 'text', v: n.text });
    if (!isEl(n) || SKIP_TAG.has(n.tagName) || SKIP_CLASS.test(cls(n))) return;
    const k = cls(n);
    if (/\b(etyl|extiw)\b/.test(k)) return void toks.push({ kind: 'lang', v: plain(n) });
    if (/\bmention\b/.test(k) && n.getAttribute('lang')) return void toks.push({ kind: 'term', el: n });
    const names = k.split(/\s+/);
    if (names.includes('mention-gloss')) return void toks.push({ kind: 'gloss', v: plain(n) });
    if (names.includes('tr')) return void toks.push({ kind: 'tr', v: plain(n) });
    if (/\b(annotation-paren|mention-gloss-paren|mention-gloss-double-quote)\b/.test(k)) return;
    n.childNodes.forEach(walk);
  };
  p.childNodes.forEach(walk);

  const root: TreeNode = { lang: ctx.lang, term: word, parents: [] };
  let tip = root;
  let child = root; // el término del que `tip` es antepasado
  let compound = false;
  let between = '';
  let lang = '';
  for (const t of toks) {
    if (t.kind === 'text') between += t.v;
    else if (t.kind === 'lang') lang = t.v;
    else if (t.kind === 'gloss' || t.kind === 'tr') {
      // Va detrás del término al que acompaña.
      if (tip !== root) tip[t.kind] ??= t.v;
    }
    else {
      const b = squash(between).replace(/\([^)]*\)|[()]/g, ' ');
      if (/[.;]|\b(cognate|compare|related|doublet|whence|equivalent|akin|see|displac|replac|influence|or|not)\b/i.test(b)) break;
      const { term, tr, gloss, ref } = termParts(t.el, ctx);
      if (/\+/.test(b)) {
        if (tip === root) break;
        if (!/^[\s+]*$/.test(b)) {
          // No sabemos leer el resto del compuesto: mejor nada que una sola pieza.
          child.parents = [];
          break;
        }
        const part: TreeNode = { lang: lang || tip.lang, term, tr, gloss, ref, parents: [] };
        child.parents.push(part);
        tip = part;
        compound = true;
        between = '';
        lang = '';
        continue;
      }
      if (compound) break; // lo que sigue ya no dice de qué pieza habla
      if (tip !== root && !/\b(from|of)\b/i.test(b)) {
        // «froumaige, formage»: variante del mismo término
        if (/^[\s,/]*$/.test(b) && !lang) tip.term += `, ${term}`;
        else break;
      } else {
        if (tip === root && !OPENING.test(b)) break;
        const node: TreeNode = { lang: lang || tip.lang, term, tr, gloss, ref, parents: [] };
        tip.parents = [node];
        child = tip;
        tip = node;
      }
      between = '';
      lang = '';
    }
  }
  return root.parents.length ? root : undefined;
}

/* ---------- Secciones ---------- */

/** Recorta la sección de una lengua antes de analizar: hay páginas de varios MB. */
function sliceLanguage(html: string, lang: string, site: Site): { section?: string; langs: string[] } {
  const heads = [...html.matchAll(/<h2\b[^>]*>[\s\S]*?<\/h2>/g)];
  const names: string[] = [];
  let section: string | undefined;
  heads.forEach((h, i) => {
    const id = decode(h[0].match(/^<h2[^>]*\bid="([^"]+)"/)?.[1] ?? '').replace(/_/g, ' ');
    const code = h[0].match(/<span id="([^"]+)" class="headline-lang"/)?.[1];
    const name = site === 'en' ? id : code && langFromCode(code);
    if (name && !names.includes(name)) names.push(name);
    const hit = site === 'en' ? id === lang : !!code && code === langCode(lang);
    if (hit && section === undefined) section = html.slice(h.index, heads[i + 1]?.index ?? html.length);
  });
  return { section, langs: names };
}

/**
 * Lenguas de una página inglesa, de la entrada más desarrollada a la menos: es
 * la mejor pista de a cuál pertenece la palabra y cuáles solo la tomaron prestada.
 */
export function langsByWeight(html: string): string[] {
  const parts = html.split(/(?=<h2\b)/);
  const weight = new Map<string, [number, number]>();
  for (const part of parts) {
    const [name] = sliceLanguage(part, '', 'en').langs;
    if (name) weight.set(name, [part.match(/<h[3-6]\b/g)?.length ?? 0, part.length]);
  }
  return [...weight].sort(([, a], [, b]) => b[0] - a[0] || b[1] - a[1]).map(([name]) => name);
}

function flatten(root: HTMLElement): HTMLElement[] {
  return root.childNodes.filter(isEl).flatMap((e) => (e.tagName === 'SECTION' ? flatten(e) : [e]));
}

function listItems(list: HTMLElement, ctx: Ctx, level = 0): Sense[] {
  return list.childNodes.filter(isEl).flatMap((li) => {
    if (li.tagName !== 'LI') return [];
    const text = inlineOf(li.childNodes, ctx, ['UL', 'OL', 'DL']);
    const sub = li.childNodes.filter(isEl).filter((c) => c.tagName === list.tagName);
    return [...(text.length ? [{ level, text }] : []), ...sub.flatMap((s) => listItems(s, ctx, level + 1))];
  });
}

const PLACEHOLDER = /^(si puedes, incorpórala|etimología faltante|this etymology is missing|rfe\b)/i;

export function parsePage(
  html: string,
  word: string,
  lang: string,
  site: Site,
): { edition?: Edition; langs: string[] } {
  const { section, langs } = sliceLanguage(html, lang, site);
  if (!section) return { langs };
  const ctx: Ctx = { site, lang };
  const root = parse(section.replace(/\sdata-mw(?:-i18n)?=(?:'[^']*'|"[^"]*")/g, ''));

  // En las raíces reconstruidas, lo que desciende de ellas va en «Derived terms».
  const recon = word.startsWith('Reconstruction:');
  const etymologies: Etymology[] = [];
  const descendants: Sense[] = [];
  let cur: Etymology | undefined;
  let mode: 'none' | 'ety' | 'pos' | 'desc' = 'none';
  let pos: PosBlock | undefined;
  const ensure = () => {
    if (!cur) etymologies.push((cur = { title: '', text: [], pos: [] }));
    return cur;
  };

  for (const el of flatten(root)) {
    if (/^H[3-6]$/.test(el.tagName)) {
      const title = plain(el);
      if (/^(Etymology|Etimología)/i.test(title)) {
        // Una entrada que empieza por la categoría gramatical ya abrió este bloque.
        etymologies.push((cur = { title, text: [], pos: [] }));
        mode = 'ety';
      } else if (/^(Descendants|Descendientes)/i.test(title) || (recon && /^Derived terms/i.test(title))) mode = 'desc';
      else if (NOT_POS.test(title)) mode = 'none';
      else {
        pos = { pos: title, senses: [] };
        ensure().pos.push(pos);
        mode = 'pos';
      }
      continue;
    }
    if (mode === 'ety' && cur) {
      if (!cur.tree) {
        const tree = /\betytree\b/.test(cls(el)) || el.querySelector('.etytree') ? parseTree(el, ctx) : undefined;
        if (tree) Object.assign(cur, { tree, treeSource: 'wiktionary' });
      }
      if (el.tagName === 'P' || el.tagName === 'DIV') {
        const line = inlineOf([el], ctx);
        const txt = inlineText(line);
        if (/[\p{L}\p{N}]/u.test(txt) && !PLACEHOLDER.test(txt)) cur.text.push(line);
        if (!cur.tree && site === 'en' && el.tagName === 'P' && cur.text.length === 1) {
          const chain = chainFromText(el, word.replace(/^Reconstruction:[^/]+\//, '*'), ctx);
          if (chain) Object.assign(cur, { tree: chain, treeSource: 'text' });
        }
      } else if (el.tagName === 'UL' || el.tagName === 'OL') {
        cur.text.push(...listItems(el, ctx).map((s) => s.text));
      }
    } else if (mode === 'pos' && pos) {
      if (el.tagName === 'OL') pos.senses.push(...listItems(el, ctx));
      else if (el.tagName === 'DL' && site === 'es') {
        for (const dd of el.childNodes.filter(isEl)) {
          if (dd.tagName !== 'DD') continue;
          const text = inlineOf(dd.childNodes, ctx, ['UL', 'OL', 'DL']);
          if (text.length) pos.senses.push({ level: 0, text });
        }
      }
    } else if (mode === 'desc') {
      const lists = el.tagName === 'UL' ? [el] : el.querySelectorAll('ul').filter((u) => !u.parentNode?.closest('ul'));
      lists.forEach((u) => descendants.push(...listItems(u, ctx)));
    }
  }

  const useful = etymologies
    .map((e) => ({ ...e, pos: e.pos.filter((p) => p.senses.length) }))
    .filter((e) => e.text.length || e.tree || e.pos.length);
  return { langs, edition: { site, etymologies: useful, descendants } };
}
