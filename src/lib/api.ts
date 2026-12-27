import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ANY, fold } from './languages';
import { langsByWeight, parsePage } from './parse';
import type { Entry } from './types';

// Wikimedia responde 403 a quien no se identifica, y en Android el valor por
// defecto es «okhttp/x». Los navegadores no dejan tocar User-Agent.
const CLIENT = 'e-tymo/0.1 (etymology dictionary app)';
const HEADERS: Record<string, string> =
  Platform.OS === 'web' ? { 'Api-User-Agent': CLIENT } : { 'User-Agent': CLIENT };

export class ApiError extends Error {
  constructor(kind: 'offline' | 'busy' | 'server', status?: number) {
    super(
      {
        offline: 'No hay conexión con Wiktionary. Comprueba tu red y vuelve a intentarlo.',
        busy: 'Wiktionary está limitando las consultas. Espera un momento y vuelve a intentarlo.',
        server: `Wiktionary ha respondido con un error${status ? ` (${status})` : ''}. Vuelve a intentarlo en un rato.`,
      }[kind],
    );
  }
}

/* Como mucho dos peticiones a la vez, y todas esperan si Wiktionary lo pide. */
let active = 0;
let pausedUntil = 0;
const waiting: (() => void)[] = [];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function request(url: string, signal?: AbortSignal): Promise<Response | null> {
  if (active >= 2) await new Promise<void>((r) => waiting.push(r));
  else active++;
  try {
    for (let attempt = 0; ; attempt++) {
      const pause = pausedUntil - Date.now();
      if (pause > 0) await sleep(pause);
      if (signal?.aborted) throw new Error('aborted');
      let res: Response;
      try {
        res = await fetch(url, { headers: HEADERS, signal });
      } catch (e) {
        if (signal?.aborted) throw e;
        throw new ApiError('offline');
      }
      if (res.ok) return res;
      if (res.status === 404) return null;
      if (res.status !== 429 && res.status !== 503) throw new ApiError('server', res.status);
      const wait = Number(res.headers.get('retry-after')) || 2 * (attempt + 1);
      if (attempt >= 2 || wait > 10) throw new ApiError('busy');
      pausedUntil = Date.now() + wait * 1000;
    }
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

async function query<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const qs = Object.entries({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const res = await request(`https://en.wiktionary.org/w/api.php?${qs}`, signal);
  if (!res) throw new ApiError('server');
  return res.json() as Promise<T>;
}

/* ---------- Fichas ---------- */

const VERSION = 'e3';
const MAX_ENTRIES = 150;
const FRESH_MS = 30 * 24 * 3600 * 1000;
const INDEX = `${VERSION}:index`;
const inflight = new Map<string, Promise<Entry | null>>();

async function page(site: 'en' | 'es', title: string): Promise<string | null> {
  const res = await request(`https://${site}.wiktionary.org/api/rest_v1/page/html/${encodeURIComponent(title)}`);
  return res && res.text();
}

type Pages = { en: string | null; es: string | null; esFailed: boolean };
const recentPages = new Map<string, Promise<Pages>>();

/** Las últimas páginas quedan en memoria: cambiar de lengua no las vuelve a bajar. */
function getPages(word: string): Promise<Pages> {
  const hit = recentPages.get(word);
  if (hit) return hit;
  const recon = word.startsWith('Reconstruction:');
  const p = Promise.allSettled([page('en', word), recon ? null : page('es', word)]).then(([en, es]) => {
    if (en.status === 'rejected') throw en.reason;
    const esFailed = es.status === 'rejected';
    if (esFailed) recentPages.delete(word);
    return { en: en.value, es: esFailed ? null : es.value, esFailed };
  });
  p.catch(() => recentPages.delete(word));
  recentPages.set(word, p);
  if (recentPages.size > 3) recentPages.delete(recentPages.keys().next().value!);
  return p;
}

/** Lenguas con entrada para la palabra: primero las favoritas, en su orden. */
export async function getLangs(word: string, favorites: string[]): Promise<string[]> {
  const { en, es } = await getPages(word);
  const langs = en ? langsByWeight(en) : [];
  // De las que solo trae la edición española, las que tienen algo que enseñar.
  const onlyEs = (es ? parsePage(es, word, ANY, 'es').langs : []).filter(
    (l) => !langs.includes(l) && parsePage(es!, word, l, 'es').edition?.etymologies.length,
  );
  const rank = (l: string) => {
    const i = favorites.indexOf(l);
    return i >= 0 ? i : favorites.length + (l === 'Translingual' ? 1 : 0);
  };
  return [...langs, ...onlyEs].sort((a, b) => rank(a) - rank(b));
}

let indexLock: Promise<void> = Promise.resolve();
function remember(key: string, entry: Entry) {
  indexLock = indexLock
    .then(async () => {
      await AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), entry }));
      const keys: string[] = JSON.parse((await AsyncStorage.getItem(INDEX)) ?? '[]');
      const next = [key, ...keys.filter((k) => k !== key)];
      const drop = next.splice(MAX_ENTRIES);
      await AsyncStorage.setItem(INDEX, JSON.stringify(next));
      if (drop.length) await AsyncStorage.multiRemove(drop);
    })
    .catch(() => {}); // sin espacio: la ficha se vuelve a pedir la próxima vez
}

/** null = la palabra no tiene entrada en esa lengua en ninguna edición. */
export function getEntry(word: string, lang: string): Promise<Entry | null> {
  const key = `${VERSION}:${lang}:${word}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = load(key, word, lang).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function load(key: string, word: string, lang: string): Promise<Entry | null> {
  let cached: { at: number; entry: Entry } | null = null;
  try {
    cached = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
  } catch {}
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.entry;
  try {
    const { en, es, esFailed } = await getPages(word);
    const a = en ? parsePage(en, word, lang, 'en') : { langs: [] };
    const b = es ? parsePage(es, word, lang, 'es') : { langs: [] };
    const entry: Entry = {
      word,
      lang,
      en: a.edition,
      es: b.edition?.etymologies.length ? b.edition : undefined,
      otherLangs: a.langs.filter((l) => l !== lang),
    };
    if (!entry.en && !entry.es) return entry.otherLangs.length ? entry : null;
    // Si la edición española falló, no se guarda una ficha incompleta.
    if (!esFailed) remember(key, entry);
    return entry;
  } catch (e) {
    if (cached) return cached.entry;
    throw e;
  }
}

/* ---------- Búsqueda ---------- */

type Member = { ns: number; title: string };

export async function suggest(prefix: string, lang: string, signal?: AbortSignal): Promise<string[]> {
  const q = prefix.trim();
  if (!q) return [];
  if (lang === ANY) {
    const any = await query<{ query?: { prefixsearch: Member[] } }>(
      { list: 'prefixsearch', pssearch: q, pslimit: '25', psnamespace: '0' },
      signal,
    );
    return (any.query?.prefixsearch ?? []).map((m) => m.title);
  }
  const starts = (t: string) => fold(t.replace(/^Reconstruction:[^/]+\//, '')).startsWith(fold(q));
  // La categoría de lemas va por lengua y en orden alfabético.
  const cat = await query<{ query?: { categorymembers: Member[] } }>(
    {
      list: 'categorymembers',
      cmtitle: `Category:${lang} lemmas`,
      cmstartsortkeyprefix: fold(q),
      cmlimit: '25',
      cmprop: 'title',
      cmtype: 'page',
    },
    signal,
  );
  const hits = (cat.query?.categorymembers ?? []).map((m) => m.title).filter(starts);
  if (hits.length) return hits;
  // Formas flexionadas y escrituras cuyo orden no es el alfabético (p. ej. kanji).
  const pre = await query<{ query?: { pages: { title: string; index: number; categories?: unknown[] }[] } }>(
    {
      generator: 'prefixsearch',
      gpssearch: q,
      gpslimit: '50',
      prop: 'categories',
      cllimit: 'max',
      clcategories: `Category:${lang} lemmas|Category:${lang} non-lemma forms`,
    },
    signal,
  );
  return (pre.query?.pages ?? [])
    .filter((p) => p.categories?.length)
    .sort((a, b) => a.index - b.index)
    .map((p) => p.title);
}

/* ---------- Orígenes ---------- */

export type Origin = { source: string; count: number };
const originCache = new Map<string, Origin[]>();

export async function getOrigins(lang: string): Promise<Origin[]> {
  const hit = originCache.get(lang);
  if (hit) return hit;
  const prefix = `${lang} terms derived from `;
  const out: Origin[] = [];
  let cont: Record<string, string> = {};
  for (let i = 0; i < 6; i++) {
    const d = await query<{
      continue?: Record<string, string>;
      query: { allcategories: { category: string; pages: number }[] };
    }>({ list: 'allcategories', acprefix: prefix.trim(), aclimit: '500', acprop: 'size', ...cont });
    for (const c of d.query.allcategories) {
      const source = c.category.slice(prefix.length);
      // «the Proto-Indo-European root *…» son miles de categorías diminutas.
      if (c.pages > 0 && c.category.startsWith(prefix) && !/^the /.test(source)) out.push({ source, count: c.pages });
    }
    if (!d.continue) break;
    cont = d.continue;
  }
  out.sort((a, b) => b.count - a.count);
  originCache.set(lang, out);
  return out;
}

export async function getOriginWords(lang: string, source: string, cont?: string) {
  const d = await query<{ continue?: { cmcontinue: string }; query?: { categorymembers: Member[] } }>({
    list: 'categorymembers',
    cmtitle: `Category:${lang} terms derived from ${source}`,
    cmlimit: '100',
    cmprop: 'title',
    cmtype: 'page',
    cmnamespace: '0|118',
    ...(cont ? { cmcontinue: cont } : {}),
  });
  return { words: (d.query?.categorymembers ?? []).map((m) => m.title), next: d.continue?.cmcontinue };
}
