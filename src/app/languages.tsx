import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { fold, LANGUAGES } from '@/lib/languages';
import { setLang, toggleFavorite, useSettings } from '@/lib/settings';
import { useTheme } from '@/lib/theme';

export default function Languages() {
  const c = useTheme();
  const { lang, favorites } = useSettings();
  const [q, setQ] = useState('');
  const list = LANGUAGES.filter((l) => fold(l.es).includes(fold(q.trim())));
  return (
    <View style={{ flex: 1, paddingHorizontal: 20 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Filtrar idiomas"
        placeholderTextColor={c.dim}
        accessibilityLabel="Filtrar idiomas"
        autoCorrect={false}
        style={[styles.input, { backgroundColor: c.sunken, color: c.ink }]}
      />
      <FlatList
        data={list}
        keyExtractor={(l) => l.name}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: c.dim, fontSize: 16, marginTop: 12 }}>Ningún idioma coincide.</Text>}
        renderItem={({ item }) => {
          const fav = favorites.includes(item.name);
          return (
            <View style={[styles.row, { borderColor: c.line }]}>
              <Pressable
                style={styles.name}
                accessibilityRole="button"
                accessibilityState={{ selected: item.name === lang }}
                onPress={() => {
                  setLang(item.name);
                  router.back();
                }}
              >
                <Text style={{ fontSize: 17, color: item.name === lang ? c.accent : c.ink, fontWeight: item.name === lang ? '600' : '400' }}>
                  {item.es}
                </Text>
              </Pressable>
              <Pressable
                style={styles.star}
                accessibilityRole="switch"
                accessibilityState={{ checked: fav }}
                accessibilityLabel={`${item.es} en favoritos`}
                onPress={() => toggleFavorite(item.name)}
              >
                <Text style={{ fontSize: 22, color: fav ? c.accent : c.dim }}>{fav ? '★' : '☆'}</Text>
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { fontSize: 17, minHeight: 50, borderRadius: 12, paddingHorizontal: 16, marginBottom: 8 },
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, minHeight: 52, justifyContent: 'center' },
  star: { width: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
});
