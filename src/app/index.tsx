import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Chip, Heading, openWord, Row } from '@/components/ui';
import { suggest } from '@/lib/api';
import { ANY, displayTitle, langEs } from '@/lib/languages';
import { clearRecents, setLang, useSettings } from '@/lib/settings';
import { serif, useTheme } from '@/lib/theme';

export default function Home() {
  const c = useTheme();
  const { lang, favorites, recents } = useSettings();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ key: string; words: string[]; error?: string }>({ key: '', words: [] });
  const q = text.trim();
  const key = `${lang}:${q}`;

  useEffect(() => {
    if (!q) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      suggest(q, lang, ctl.signal)
        .then((words) => !ctl.signal.aborted && setFound({ key, words }))
        .catch((e) => !ctl.signal.aborted && setFound({ key, words: [], error: e.message }));
    }, 300);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, lang, key]);

  const go = (word: string) => openWord({ word, lang });
  const chips = lang === ANY || favorites.includes(lang) ? favorites : [lang, ...favorites];
  const done = found.key === key;
  // Mientras llega la respuesta se mantienen las sugerencias que siguen valiendo.
  const words = done ? found.words : found.words.filter((w) => w.startsWith(q));

  return (
    <View style={styles.screen}>
      <View style={styles.wrap}>
        <Chip label="Todos" on={lang === ANY} onPress={() => setLang(ANY)} />
        {chips.map((l) => (
          <Chip key={l} label={langEs(l)} on={l === lang} onPress={() => setLang(l)} />
        ))}
        <Chip label="Más idiomas" onPress={() => router.push('/languages')} />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => q && go(q)}
        placeholder={`Busca una palabra en ${langEs(lang)}`}
        placeholderTextColor={c.dim}
        accessibilityLabel={`Buscar en ${langEs(lang)}`}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.input, { backgroundColor: c.sunken, color: c.ink }]}
      />
      {q ? (
        <FlatList
          data={words}
          keyExtractor={(w) => w}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => <Row isWord title={displayTitle(item)} onPress={() => go(item)} />}
          ListFooterComponent={
            <>
              {done && !words.length ? (
                <Text style={[styles.note, { color: c.dim }]}>
                  {found.error ?? (lang === ANY ? 'No hay palabras que empiecen así.' : `No hay palabras en ${langEs(lang)} que empiecen así.`)}
                </Text>
              ) : null}
              {words.includes(q) ? null : <Row title={`Abrir «${q}»`} onPress={() => go(q)} />}
            </>
          }
        />
      ) : (
        <FlatList
          data={recents}
          keyExtractor={(r) => `${r.lang}:${r.word}`}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              {lang === ANY ? null : (
                <Row title={`Palabras en ${langEs(lang)} por origen`} detail="Ver" onPress={() => router.push('/origins')} />
              )}
              {recents.length ? <Heading>Consultadas</Heading> : null}
            </>
          }
          renderItem={({ item }) => (
            <Row isWord title={displayTitle(item.word)} detail={langEs(item.lang)} onPress={() => openWord(item)} />
          )}
          ListFooterComponent={
            recents.length ? (
              <View style={{ alignItems: 'flex-start', marginVertical: 16 }}>
                <Chip label="Borrar historial" onPress={clearRecents} />
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { fontFamily: serif, fontSize: 19, minHeight: 54, borderRadius: 12, paddingHorizontal: 16, marginVertical: 14 },
  note: { fontSize: 16, lineHeight: 24, marginVertical: 12 },
});
