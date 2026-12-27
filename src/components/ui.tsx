import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { langEs } from '@/lib/languages';
import { serif, useTheme } from '@/lib/theme';
import type { Inline, WordRef } from '@/lib/types';

export const openWord = (r: WordRef) => router.push({ pathname: '/word', params: { w: r.word, lang: r.lang } });

/** `quiet` deja los enlaces sin color, para definiciones donde casi todo enlaza. */
export function Rich({ runs, size = 16, quiet }: { runs: Inline[]; size?: number; quiet?: boolean }) {
  const c = useTheme();
  return (
    <Text style={{ color: c.ink, fontSize: size, lineHeight: size * 1.5 }}>
      {runs.map((r, i) => (
        <Text
          key={i}
          onPress={r.ref ? () => openWord(r.ref!) : undefined}
          accessibilityRole={r.ref ? 'link' : undefined}
          style={[
            r.i && { fontFamily: serif, fontStyle: 'italic' },
            r.b && { fontWeight: '600' },
            r.ref && !quiet && { color: c.accent },
          ]}
        >
          {r.t}
        </Text>
      ))}
    </Text>
  );
}

export function Row({ title, detail, isWord, onPress }: { title: string; detail?: string; isWord?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: c.line }}
      style={[styles.row, { borderColor: c.line }]}
    >
      <Text style={[{ color: c.ink, fontSize: 17, flexShrink: 1 }, isWord && { fontFamily: serif, fontSize: 19 }]}>{title}</Text>
      {detail ? <Text style={{ color: c.dim, fontSize: 14 }}>{detail}</Text> : null}
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[styles.chip, { backgroundColor: on ? c.accent : c.sunken }]}
    >
      <Text style={{ color: on ? c.onAccent : c.ink, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export const LangChips = ({ word, langs }: { word: string; langs: string[] }) => (
  <View style={styles.wrap}>
    {langs.map((l) => (
      <Chip key={l} label={langEs(l)} onPress={() => openWord({ word, lang: l })} />
    ))}
  </View>
);

export function Heading({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 28, marginBottom: 10 }}>
      {children}
    </Text>
  );
}

export const Loading = () => (
  <ActivityIndicator style={{ marginTop: 48 }} size="large" color={useTheme().accent} accessibilityLabel="Cargando" />
);

export function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useTheme();
  return (
    <View style={{ marginTop: 32, gap: 16, alignItems: 'flex-start' }}>
      <Text style={{ color: c.ink, fontSize: 16, lineHeight: 24 }}>{message}</Text>
      {onRetry ? <Chip label="Reintentar" on onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
