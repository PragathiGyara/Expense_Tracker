import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

export type MenuSection<K extends string> = {
  key: K;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
};

type Props<K extends string> = {
  visible: boolean;
  title: string;
  sections: MenuSection<K>[];
  onSelect: (key: K) => void;
  onClose: () => void;
};

const PANEL_WIDTH = 280;

/** A drawer that slides in from the right and lists a screen's sections. */
export function SectionMenu<K extends string>({ visible, title, sections, onSelect, onClose }: Props<K>) {
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(PANEL_WIDTH)).current;

  useEffect(() => {
    if (!visible) return;
    slide.setValue(PANEL_WIDTH);
    Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  }, [visible, slide]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
        <Animated.View
          style={[
            styles.panel,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, transform: [{ translateX: slide }] },
          ]}
        >
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </Pressable>
          </View>
          {sections.map((s) => (
            <Pressable
              key={s.key}
              accessibilityRole="button"
              onPress={() => onSelect(s.key)}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            >
              <Ionicons name={s.icon} size={20} color={colors.primary} />
              <Text style={styles.itemText}>{s.title}</Text>
            </Pressable>
          ))}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  panel: {
    width: PANEL_WIDTH,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  panelTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 48,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  itemPressed: { backgroundColor: colors.primarySoft },
  itemText: { fontSize: 16, fontWeight: '600', color: colors.text },
});
