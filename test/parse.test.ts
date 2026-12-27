import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inlineText, langsByWeight, parseHref, parsePage } from '../src/lib/parse';
import type { TreeNode } from '../src/lib/types';

// Extractos de Wiktionary, CC BY-SA 4.0 (ver README).
const load = (f: string, word: string, lang: string, site: 'en' | 'es' = 'en') => {
  const { edition } = parsePage(readFileSync(`test/fixtures/${f}.html`, 'utf8'), word, lang, site);
  assert.ok(edition);
  return edition;
};
const line = (n: TreeNode): string[] => [`${n.lang}: ${n.term}`, ...(n.parents.length === 1 ? line(n.parents[0]) : [])];

test('árbol con ramas: ojo', () => {
  const [e] = load('en-ojo', 'ojo', 'Spanish').etymologies;
  assert.equal(e.treeSource, 'wiktionary');
  assert.deepEqual(line(e.tree!), ['Spanish: ojo', 'Old Spanish: ojo', 'Vulgar Latin: oclus', 'Classical Latin: oculus']);
  const oculus = e.tree!.parents[0].parents[0].parents[0];
  assert.deepEqual(oculus.ref, { word: 'oculus', lang: 'Latin' });
  assert.deepEqual(oculus.parents.map((p) => p.term), ['*h₃ekʷ-', '-ulus']);
  assert.equal(oculus.parents[0].label, 'derivado');
});

test('sin árbol, la cadena sale del texto y se corta en los cognados: fromage', () => {
  const [e] = load('en-fromage', 'fromage', 'French').etymologies;
  assert.equal(e.treeSource, 'text');
  assert.deepEqual(line(e.tree!), [
    'French: fromage',
    'Middle French: froumaige, formage',
    'Old French: formage',
    'Early Medieval Latin: fōrmāticum',
    'Latin: fōrma',
  ]);
  const forma = e.tree!.parents[0].parents[0].parents[0].parents[0];
  assert.equal(forma.gloss, 'mould');
});

test('un compuesto no se presenta como línea directa: *okъno', () => {
  const [e] = load('en-okno', 'Reconstruction:Proto-Slavic/okъno', 'Proto-Slavic').etymologies;
  assert.equal(e.tree, undefined);
  assert.match(inlineText(e.text[0]), /^\*oko/);
});

test('varias etimologías por palabra: banco', () => {
  const en = load('en-banco', 'banco', 'Spanish').etymologies;
  assert.deepEqual(en.map((e) => e.pos.map((p) => p.pos)), [['Noun'], ['Verb']]);
  const es = load('es-banco', 'banco', 'Spanish', 'es').etymologies;
  assert.equal(es.length, 2);
  assert.match(inlineText(es[1].text[0]), /bancar/);
});

test('edición española: texto, acepciones y enlaces', () => {
  const [e] = load('es-ojo', 'ojo', 'Spanish', 'es').etymologies;
  assert.match(inlineText(e.text[0]), /^Del castellano antiguo ojo/);
  assert.deepEqual(e.text[0].find((r) => r.t === 'oculus')?.ref, { word: 'oculus', lang: 'Latin' });
  assert.match(inlineText(e.pos[0].senses[0].text), /^Órgano sensible a la luz/);
});

test('descendientes con su nivel: oculus', () => {
  const d = load('en-oculus', 'oculus', 'Latin').descendants;
  assert.ok(d.length > 40);
  assert.equal(d[0].level, 0);
  assert.ok(d.some((x) => /Spanish: ojo/.test(inlineText(x.text))));
});

test('lengua ausente: devuelve las que sí están', () => {
  const r = parsePage(readFileSync('test/fixtures/en-ojo.html', 'utf8'), 'ojo', 'French', 'en');
  assert.equal(r.edition, undefined);
  assert.deepEqual(r.langs, ['Ladino', 'Spanish']);
});

test('las lenguas de la edición española se leen por su código', () => {
  const r = parsePage(readFileSync('test/fixtures/es-ojo.html', 'utf8'), 'ojo', '*', 'es');
  assert.equal(r.edition, undefined);
  assert.ok(r.langs.includes('Spanish'));
});

test('la lengua principal es la de la entrada más desarrollada, no la más larga', () => {
  const html =
    `<h2 id="Finnish">Finnish</h2><h3>Noun</h3><p>${'x'.repeat(500)}</p>` +
    '<h2 id="French">French</h2><h3>Etymology</h3><h3>Preposition</h3><h2 id="Old_French">Old French</h2><h3>Noun</h3>';
  assert.deepEqual(langsByWeight(html), ['French', 'Finnish', 'Old French']);
});

test('enlaces', () => {
  const ctx = { site: 'en' as const, lang: 'Spanish' };
  assert.equal(parseHref('./x?action=edit&redlink=1#Latin', ctx), undefined);
  assert.equal(parseHref('./Appendix:Glossary#inherited', ctx), undefined);
  assert.deepEqual(parseHref('./a%C3%A7%C3%BAcar#Old_Spanish', ctx), { word: 'açúcar', lang: 'Old Spanish' });
  assert.deepEqual(parseHref('./banco#Etymology_2', ctx), { word: 'banco', lang: 'Spanish' });
});

const mini = (...ps: string[]) =>
  parsePage(`<h2 id="Japanese">Japanese</h2><h3 id="Etymology">Etymology</h3>${ps.map((p) => `<p>${p}</p>`).join('')}`, '窓', 'Japanese', 'en')
    .edition!.etymologies[0];
const windows = '<span class="etyl">English</span> <i class="mention" lang="en"><a href="./Windows#English">Windows</a></i>';

test('un comentario sobre un sentido no se toma por el origen: 窓', () => {
  const note = `The Microsoft Windows sense is a semantic loan from ${windows}.`;
  assert.equal(mini('Compound of two words.', note).tree, undefined);
  assert.equal(mini(note).tree, undefined);
  assert.equal(mini('Of unknown origin.', `Borrowed from ${windows}.`).tree, undefined);
  assert.equal(mini(`Borrowed from ${windows}.`).tree!.parents[0].term, 'Windows');
});

test('un compuesto al final de la cadena enseña todas sus piezas: avec', () => {
  const m = (lang: string, code: string, t: string) =>
    `<span class="etyl">${lang}</span> <i class="mention" lang="${code}">${t}</i>`;
  const part = (t: string) => `<i class="mention" lang="la">${t}</i>`;
  const e = mini(`From ${m('Old French', 'fro', 'avoc')}, from ${m('Latin', 'la', 'apud')} + ${part('hoc')} + ${part('-que')}. First used.`);
  assert.deepEqual(e.tree!.parents[0].parents.map((p) => `${p.lang}: ${p.term}`), ['Latin: apud', 'Latin: hoc', 'Latin: -que']);
  const odd = mini(`From ${m('Old French', 'fro', 'avoc')}, from ${m('Latin', 'la', 'apud')} + the suffix ${part('-que')}.`);
  assert.deepEqual(odd.tree!.parents[0].parents, []);
});
