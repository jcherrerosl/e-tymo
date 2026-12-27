import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tree } from '@/components/tree';
import { Chip, Heading, LangChips, Loading, Problem, Rich } from '@/components/ui';
import { getEntry, getLangs } from '@/lib/api';
import { ANY, displayTitle, langEs } from '@/lib/languages';
import { addRecent, useSettings } from '@/lib/settings';
import { serif, useTheme } from '@/lib/theme';
import type { Entry, Etymology, PosBlock, Sense } from '@/lib/types';
import { useAsync } from '@/lib/use-async';

export default function Word() {
  const { w = '', lang = ANY } = useLocalSearchParams<{ w: string; lang: string }>();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}>
      <Text accessibilityRole="header" selectable style={{ fontFamily: serif, fontSize: 40, lineHeight: 52, color: c.ink }}>
        {displayTitle(w)}
      </Text>
      {lang === ANY ? <AnyLanguage w={w} /> : <InLanguage w={w} lang={lang} />}
    </ScrollView>
  );
}

/** Abre la primera lengua que tenga la palabra y deja saltar a las demás. */
function AnyLanguage({ w }: { w: string }) {
  const { favorites } = useSettings();
  const [picked, setPicked] = useState<string>();
  const { data, error, loading, retry } = useAsync(useCallback(() => getLangs(w, favorites), [w, favorites]));
  if (loading) return <Loading />;
  if (error) return <Problem message={error} onRetry={retry} />;
  if (!data?.length) return <Problem message={`Wiktionary no tiene «${displayTitle(w)}» en ningún idioma.`} />;
  const lang = picked ?? data[0];
  if (data.length === 1) return <InLanguage w={w} lang={lang} />;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}>
        {data.map((l) => (
          <Chip key={l} label={langEs(l)} on={l === lang} onPress={() => setPicked(l)} />
        ))}
      </ScrollView>
      <InLanguage key={lang} w={w} lang={lang} switcher />
    </>
  );
}

/** `switcher`: la lengua ya se ve y se cambia arriba, así que no se repite. */
function InLanguage({ w, lang, switcher }: { w: string; lang: string; switcher?: boolean }) {
  const c = useTheme();
  const { data, error, loading, retry } = useAsync(useCallback(() => getEntry(w, lang), [w, lang]));
  const exists = !!(data?.en || data?.es);

  useEffect(() => {
    if (exists) addRecent({ word: w, lang });
  }, [exists, w, lang]);

  return (
    <>
      {switcher ? null : <Text style={{ color: c.dim, fontSize: 16, marginBottom: 20 }}>{langEs(lang)}</Text>}
      {loading ? (
        <Loading />
      ) : error ? (
        <Problem message={error} onRetry={retry} />
      ) : exists ? (
        <EntryView entry={switcher ? { ...data!, otherLangs: [] } : data!} />
      ) : (
        <>
          <Problem message={`Wiktionary no tiene «${displayTitle(w)}» en ${langEs(lang)}.`} />
          {data?.otherLangs.length ? (
            <>
              <Heading>Sí la tiene en</Heading>
              <LangChips word={w} langs={data.otherLangs} />
            </>
          ) : null}
        </>
      )}
    </>
  );
}

function EntryView({ entry }: { entry: Entry }) {
  const c = useTheme();
  const es = entry.es?.etymologies ?? [];
  const en = entry.en?.etymologies ?? [];
  // Con una sola etimología en cada edición son la misma: texto español y árbol
  // inglés van juntos. Con varias no hay forma fiable de emparejarlas.
  const merge = es.length === 1 && en.length === 1;
  const descendants = entry.en?.descendants ?? [];

  return (
    <>
      {merge ? (
        <Card ety={{ ...es[0], text: es[0].text.length ? es[0].text : en[0].text, tree: en[0].tree, treeSource: en[0].treeSource }} />
      ) : (
        [...es].map((e, i) => <Card key={i} ety={e} number={es.length > 1 ? i + 1 : 0} />)
      )}
      {merge && es[0].text.length && en[0].text.length ? (
        <Fold label="Explicación en inglés">
          {en[0].text.map((t, i) => (
            <Rich key={i} runs={t} />
          ))}
        </Fold>
      ) : null}
      {!merge && en.length ? (
        <>
          {es.length ? <Heading>En la edición inglesa</Heading> : null}
          {en.map((e, i) => (
            <Card key={i} ety={e} number={en.length > 1 ? i + 1 : 0} />
          ))}
        </>
      ) : null}
      {descendants.length ? (
        <>
          <Heading>Descendientes</Heading>
          <Descendants items={descendants} />
        </>
      ) : null}
      {entry.otherLangs.length ? (
        <>
          <Heading>La misma forma en otras lenguas</Heading>
          <LangChips word={entry.word} langs={entry.otherLangs} />
        </>
      ) : null}
      <View style={[styles.source, { borderColor: c.line }]}>
        <Text style={{ color: c.dim, fontSize: 14, lineHeight: 21 }}>
          Contenido de Wiktionary, con licencia CC BY-SA 4.0. Fuente:{' '}
          {([entry.en && 'en', entry.es && 'es'] as const)
            .filter((s) => !!s)
            .map((s, i) => (
              <Text
                key={s}
                accessibilityRole="link"
                style={{ color: c.accent }}
                onPress={() => Linking.openURL(`https://${s}.wiktionary.org/wiki/${encodeURIComponent(entry.word)}`)}
              >
                {i ? ' y ' : ''}
                {s}.wiktionary.org
              </Text>
            ))}
        </Text>
      </View>
    </>
  );
}

function Card({ ety, number = 0 }: { ety: Etymology; number?: number }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 20 }}>
      {number ? <Heading>Etimología {number}</Heading> : null}
      {ety.text.length ? (
        <View style={{ gap: 8, marginBottom: 20 }}>
          {ety.text.map((t, i) => (
            <Rich key={i} runs={t} size={17} />
          ))}
        </View>
      ) : ety.tree ? null : (
        <Text style={{ color: c.dim, fontSize: 16, marginBottom: 12 }}>Wiktionary no explica el origen de esta entrada.</Text>
      )}
      {ety.tree ? (
        <View style={{ marginBottom: 8 }}>
          <Tree node={ety.tree} />
          {ety.treeSource === 'text' ? (
            <Text style={{ color: c.dim, fontSize: 14, lineHeight: 20 }}>
              Línea deducida del texto: Wiktionary aún no tiene árbol para esta palabra.
            </Text>
          ) : null}
        </View>
      ) : null}
      {ety.pos.map((p, i) => (
        <Senses key={i} block={p} />
      ))}
    </View>
  );
}

const POS_ES: Record<string, string> = {
  Noun: 'Sustantivo',
  'Proper noun': 'Nombre propio',
  Verb: 'Verbo',
  Adjective: 'Adjetivo',
  Adverb: 'Adverbio',
  Pronoun: 'Pronombre',
  Preposition: 'Preposición',
  Conjunction: 'Conjunción',
  Interjection: 'Interjección',
  Determiner: 'Determinante',
  Article: 'Artículo',
  Numeral: 'Numeral',
  Number: 'Número',
  Particle: 'Partícula',
  Participle: 'Participio',
  Prefix: 'Prefijo',
  Suffix: 'Sufijo',
  Root: 'Raíz',
  Phrase: 'Locución',
  Proverb: 'Refrán',
  Letter: 'Letra',
  Contraction: 'Contracción',
};

function Senses({ block }: { block: PosBlock }) {
  const c = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? block.senses : block.senses.slice(0, 4);
  let n = 0;
  return (
    <View style={{ marginTop: 14, gap: 6 }}>
      <Text style={{ color: c.dim, fontSize: 15, fontWeight: '600' }}>{POS_ES[block.pos] ?? block.pos}</Text>
      {shown.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: s.level * 24 }}>
          <Text style={{ color: c.dim, fontSize: 16, lineHeight: 24, minWidth: 18 }}>{s.level ? '–' : ++n}</Text>
          <View style={{ flex: 1 }}>
            <Rich runs={s.text} quiet />
          </View>
        </View>
      ))}
      {block.senses.length > shown.length ? (
        <More label={`Ver las ${block.senses.length} acepciones`} onPress={() => setAll(true)} />
      ) : null}
    </View>
  );
}

function Descendants({ items }: { items: Sense[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 12);
  return (
    <View style={{ gap: 6 }}>
      {shown.map((d, i) => (
        <View key={i} style={{ paddingLeft: Math.min(d.level, 6) * 16 }}>
          <Rich runs={d.text} />
        </View>
      ))}
      {items.length > shown.length ? <More label={`Ver los ${items.length} descendientes`} onPress={() => setAll(true)} /> : null}
    </View>
  );
}

const More = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <View style={{ alignItems: 'flex-start', marginTop: 6 }}>
    <Chip label={label} onPress={onPress} />
  </View>
);

function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.fold, { borderColor: c.line }]}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.foldHead}
      >
        <Text style={{ color: c.ink, fontSize: 16 }}>{label}</Text>
        <Text style={{ color: c.dim, fontSize: 15 }}>{open ? 'Ocultar' : 'Ver'}</Text>
      </Pressable>
      {open ? <View style={{ gap: 8, paddingBottom: 14 }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0, marginHorizontal: -20, marginTop: 8, marginBottom: 20 },
  stripContent: { gap: 8, paddingHorizontal: 20 },
  source: { marginTop: 32, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
  fold: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  foldHead: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
