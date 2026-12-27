import { Pressable, StyleSheet, Text, View } from 'react-native';
import { langEs } from '@/lib/languages';
import { serif, useTheme } from '@/lib/theme';
import type { TreeNode } from '@/lib/types';
import { openWord } from './ui';

/**
 * De la palabra actual hacia atrás. La línea directa baja sin sangrar para que
 * quepa en el móvil; solo se sangra cuando un término procede de varios.
 */
export function Tree({ node, root = true }: { node: TreeNode; root?: boolean }) {
  const c = useTheme();
  const line: TreeNode[] = [node];
  while (line[line.length - 1].parents.length === 1) line.push(line[line.length - 1].parents[0]);
  const fork = line[line.length - 1].parents;
  return (
    <View>
      {line.map((n, i) => (
        <Item key={i} node={n} current={root && i === 0} last={i === line.length - 1 && !fork.length} />
      ))}
      {fork.length ? (
        <View style={[styles.fork, { borderColor: c.line }]}>
          {fork.map((n, i) => (
            <Tree key={i} node={n} root={false} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Item({ node, current, last }: { node: TreeNode; current: boolean; last: boolean }) {
  const c = useTheme();
  const { ref } = node;
  const link = ref && !current;
  return (
    <Pressable
      disabled={!link}
      onPress={() => ref && openWord(ref)}
      accessibilityRole={link ? 'link' : 'text'}
      style={styles.item}
    >
      <View style={styles.rail}>
        <View style={[styles.dot, { borderColor: c.accent, backgroundColor: current ? c.accent : c.bg }]} />
        {last ? null : <View style={[styles.stem, { backgroundColor: c.line }]} />}
      </View>
      <View style={styles.body}>
        <Text style={{ color: c.dim, fontSize: 14 }}>
          {langEs(node.lang)}
          {node.label ? ` · ${node.label}` : ''}
        </Text>
        <Text style={{ color: link ? c.accent : c.ink, fontFamily: serif, fontSize: 21, lineHeight: 29 }}>
          {node.term}
          {node.tr ? <Text style={{ color: c.dim, fontSize: 16, fontStyle: 'italic' }}>{`  ${node.tr}`}</Text> : null}
        </Text>
        {node.gloss ? <Text style={{ color: c.dim, fontSize: 15 }}>«{node.gloss}»</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 12, minHeight: 60 },
  rail: { width: 12, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 4 },
  stem: { width: 2, flex: 1, marginTop: 4 },
  body: { flex: 1, paddingBottom: 14 },
  fork: { marginLeft: 5, paddingLeft: 18, borderLeftWidth: 2 },
});
