import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { searchItems, searchWords, type SearchItem } from './searchLogic';
import { useStudioText } from './studioText';
import type { PackDraft } from './teacherPackLogic';
import { STUDIO_FONT } from './studioFonts';
import { useKeptForOwner } from './studioOwnerOnly';
import { StyleSheet } from 'react-native';

const KIND_ICON = { vocabulary: 'style', grammar: 'spellcheck', chapter: 'bookmarks', word: 'translate' } as const;

// The one search field in the header: words, lessons and chapters. Results open under it; "/" or Ctrl+K focuses it.
export function StudioGlobalSearch({
  items,
  draft,
  isOwner,
  onPick,
}: {
  items: SearchItem[];
  draft: PackDraft | null;
  isOwner: boolean;
  onPick: (item: SearchItem) => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const lessons = useMemo(() => searchItems(items, query, 12), [items, query]);
  const kept = useKeptForOwner();
  const words = useMemo(() => (draft ? searchWords(draft, isOwner, query, 8, kept.vocabulary) : []), [draft, isOwner, query, kept.vocabulary]);
  const ready = query.trim().length >= 2;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      const shortcut = (event.key === '/' && !typing) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k');
      if (!shortcut) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => () => clearTimeout(blurTimer.current), []);

  const pick = (item: SearchItem) => {
    setQuery('');
    setFocused(false);
    inputRef.current?.blur();
    onPick(item);
  };
  const originLabel = (item: SearchItem) => (item.origin === 'yours' ? t('yourLessonsShort') : item.origin === 'app' ? t('ellieLessonsShort') : t('navLibrary'));
  const open = focused && query.length > 0;

  const rows = (list: SearchItem[]) =>
    list.map((item) => (
      <Pressable
        key={item.key}
        onPress={() => pick(item)}
        accessibilityRole="button"
        accessibilityLabel={item.kind === 'word' ? `${item.title}, ${item.hint}` : item.title}
        style={[s.row, { borderBottomColor: colors.divider }]}
      >
        <MaterialIcons name={KIND_ICON[item.kind]} size={20} color={colors.muted} />
        <View style={s.rowText}>
          <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
          <Text style={[s.rowMeta, { color: colors.muted }]} numberOfLines={1}>{[item.hint, originLabel(item)].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
    ));

  return (
    <View accessibilityRole="search" style={s.wrap}>
      <View style={[s.field, { borderColor: focused ? colors.primary : colors.inputBorder, backgroundColor: colors.card }]}>
        <MaterialIcons name="search" size={20} color={colors.muted} />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          onFocus={() => {
            clearTimeout(blurTimer.current);
            setFocused(true);
          }}
          onBlur={() => {
            // A tap on a result must land before the list closes.
            blurTimer.current = setTimeout(() => setFocused(false), 200);
          }}
          onSubmitEditing={() => {
            const first = lessons[0] ?? words[0];
            if (first) pick(first);
          }}
          placeholder={t('searchPlaceholder')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t('searchPlaceholder')}
          returnKeyType="search"
          style={[s.input, { color: colors.text }]}
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('close')} style={s.clear}>
            <MaterialIcons name="close" size={18} color={colors.secondaryText} />
          </Pressable>
        )}
      </View>

      {open && (
        <View style={[s.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ScrollView keyboardShouldPersistTaps="handled" style={s.panelScroll}>
            {!ready ? (
              <Text style={[s.empty, { color: colors.muted }]}>{t('searchHint')}</Text>
            ) : lessons.length + words.length === 0 ? (
              <Text style={[s.empty, { color: colors.muted }]}>{t('nothingFound')}</Text>
            ) : (
              <>
                {lessons.length > 0 && (
                  <>
                    <Text style={[s.group, { color: colors.secondaryText }]}>{t('searchGroupLessons')}</Text>
                    {rows(lessons)}
                  </>
                )}
                {words.length > 0 && (
                  <>
                    <Text style={[s.group, { color: colors.secondaryText }]}>{t('searchGroupWords')}</Text>
                    {rows(words)}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, maxWidth: 560, zIndex: 50 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingLeft: 12, paddingRight: 4, minHeight: 46 },
  input: { flex: 1, minWidth: 0, fontSize: 15, minHeight: 44, fontFamily: STUDIO_FONT, fontWeight: '600' },
  clear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  panel: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 12px 32px rgba(15,23,42,0.18)' } as object) : { elevation: 8 }),
  },
  panelScroll: { maxHeight: 420 },
  group: { fontSize: 13, fontWeight: '800', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMeta: { fontSize: 13 },
  empty: { fontSize: 14, padding: 16 },
});
