import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Text } from 'react-native';
import { Loading, openWord, Problem, Row } from '@/components/ui';
import { getOriginWords } from '@/lib/api';
import { displayTitle, langEs } from '@/lib/languages';
import { useTheme } from '@/lib/theme';

export default function Origin() {
  const { lang = '', source = '' } = useLocalSearchParams<{ lang: string; source: string }>();
  const c = useTheme();
  const [words, setWords] = useState<string[]>([]);
  const [next, setNext] = useState<string>();
  const [status, setStatus] = useState<'loading' | 'idle' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const busy = useRef(false);

  // El estado inicial ya es 'loading', así que la primera carga no lo toca.
  const fetchPage = useCallback(
    (cont?: string) => {
      if (busy.current) return;
      busy.current = true;
      getOriginWords(lang, source, cont)
        .then(
          (page) => {
            setWords((w) => (cont ? [...new Set([...w, ...page.words])] : page.words));
            setNext(page.next);
            setStatus('idle');
          },
          (e: Error) => {
            setMessage(e.message);
            setStatus('error');
          },
        )
        .finally(() => {
          busy.current = false;
        });
    },
    [lang, source],
  );
  const load = (cont?: string) => {
    setStatus('loading');
    fetchPage(cont);
  };

  useEffect(() => fetchPage(), [fetchPage]);

  return (
    <FlatList
      data={words}
      keyExtractor={(w) => w}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      onEndReached={() => next && status === 'idle' && load(next)}
      ListHeaderComponent={
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 24, lineHeight: 32, fontWeight: '700', marginBottom: 12 }}>
          Palabras en {langEs(lang)} con origen en: {langEs(source)}
        </Text>
      }
      renderItem={({ item }) => <Row isWord title={displayTitle(item)} onPress={() => openWord({ word: item, lang })} />}
      ListFooterComponent={
        status === 'loading' ? <Loading /> : status === 'error' ? <Problem message={message} onRetry={() => load(next)} /> : undefined
      }
    />
  );
}
