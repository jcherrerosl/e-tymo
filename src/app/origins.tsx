import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { Loading, Problem, Row } from '@/components/ui';
import { getOrigins } from '@/lib/api';
import { fold, langEs } from '@/lib/languages';
import { useSettings } from '@/lib/settings';
import { useTheme } from '@/lib/theme';
import { useAsync } from '@/lib/use-async';

export default function Origins() {
  const c = useTheme();
  const { lang } = useSettings();
  const [q, setQ] = useState('');
  const { data, error, loading, retry } = useAsync(useCallback(() => getOrigins(lang), [lang]));
  const f = fold(q.trim());
  const list = (data ?? []).filter((o) => fold(langEs(o.source)).includes(f) || fold(o.source).includes(f));
  return (
    <View style={{ flex: 1, paddingHorizontal: 20 }}>
      <Text style={{ color: c.dim, fontSize: 16, lineHeight: 24, marginBottom: 12 }}>
        De qué lenguas proceden, directa o indirectamente, las palabras en {langEs(lang)}.
      </Text>
      {loading ? (
        <Loading />
      ) : error ? (
        <Problem message={error} onRetry={retry} />
      ) : (
        <>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Filtrar lenguas de origen"
            placeholderTextColor={c.dim}
            accessibilityLabel="Filtrar lenguas de origen"
            autoCorrect={false}
            style={{ fontSize: 17, minHeight: 50, borderRadius: 12, paddingHorizontal: 16, marginBottom: 8, backgroundColor: c.sunken, color: c.ink }}
          />
          <FlatList
            data={list}
            keyExtractor={(o) => o.source}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={{ color: c.dim, fontSize: 16, marginTop: 12 }}>No hay orígenes que mostrar.</Text>}
            renderItem={({ item }) => (
              <Row
                title={langEs(item.source)}
                detail={item.count.toLocaleString('es')}
                onPress={() => router.push({ pathname: '/origin', params: { lang, source: item.source } })}
              />
            )}
          />
        </>
      )}
    </View>
  );
}
