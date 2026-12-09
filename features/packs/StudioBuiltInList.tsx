import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { useTheme } from './studioTokens';
import { useStudioText } from './studioText';
import { matchesQuery } from './searchLogic';
import { LessonThumb } from './StudioParts';
import { styles as formStyles } from './studioStyles';
import { AccordionRow, Button, Card, IconButton, InfoNote, Pill, SearchField, Segmented, SectionTitle } from './StudioUI';

// "Ellie's lessons" (or chapters): what is already built into Ellie, which the teacher can adjust or hide from students.
// The same list serves vocabulary, grammar and chapters: the page says what each item is and what adjusting it opens.

export type BuiltInItem = {
  id: string;
  title: string;
  // "Built-in · 3 exercises": only when that is known.
  meta?: string;
  hidden: boolean;
  edited: boolean;
  // Erased by the owner: left out of the list, only shown under the Erased filter to be brought back.
  erased?: boolean;
  // Kept for the original Ellie: teachers cannot use it. `locked`: it always is (a promoted lesson), so there is nothing to switch.
  ownerOnly?: boolean;
  locked?: boolean;
  thumb?: any;
  icon?: string;
  // One of your own Studio lessons: it is only listed when the group's order is changed.
  own?: boolean;
};
// `rename`: the group's name can be changed by the owner. `value` is the name students read now, `original` the one it was built with.
// `orderItems`: everything students see in the group, in their order, when it holds more than `items`.
export type BuiltInGroup = { key: string; title: string; items: BuiltInItem[]; orderItems?: BuiltInItem[]; rename?: { value: string; original: string } };

type Filter = 'all' | 'edited' | 'hidden' | 'erased';

// What the list remembers: how it is sorted, which filter is on, and which categories are open. The page keeps it,
// so closing an editor brings the list back exactly as it was.
export const useBuiltInListState = () => {
  const [sort, setSort] = useState<'category' | 'az'>('category');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  return { sort, setSort, filter, setFilter, open, setOpen };
};
export type BuiltInListState = ReturnType<typeof useBuiltInListState>;

export function BuiltInSection({
  title,
  kind,
  groups,
  query,
  onQueryChange,
  filterPlaceholder,
  onAdjust,
  onSetHidden,
  onSetErased,
  onSetOwnerOnly,
  onRestore,
  onRenameGroup,
  rowRef,
  state,
  move,
  onReorder,
  groupOrder,
}: {
  title: string;
  kind: 'lessons' | 'chapters';
  groups: BuiltInGroup[];
  query: string;
  onQueryChange: (text: string) => void;
  filterPlaceholder: string;
  onAdjust: (id: string) => void;
  onSetHidden: (ids: string[], hidden: boolean) => void;
  // Lessons (not chapters) can be erased: hidden from students and gone from the list, until brought back.
  onSetErased?: (ids: string[], erased: boolean) => void;
  // Lessons (not chapters) can be kept for the original Ellie.
  onSetOwnerOnly?: (ids: string[], ownerOnly: boolean) => void;
  onRestore: (id: string) => void;
  // A group with `rename` shows a box for its name; null puts the original name back.
  onRenameGroup?: (key: string, name: string | null) => void;
  // The page's way of finding a row again after an editor closes (see useReturnToRow).
  rowRef: (id: string) => (node: unknown) => void;
  state: BuiltInListState;
  // Moving a lesson to another group: the groups it can go to, and what a new name creates.
  move?: {
    targets: Array<{ key: string; label: string }>;
    newLabel: string;
    onMove: (id: string, target: { key: string } | { newName: string }) => void;
  };
  // The new order of a group's items, first to last.
  onReorder?: (groupKey: string, ids: string[]) => void;
  // The order of the groups themselves. A group only moves within its section (a grammar level).
  groupOrder?: {
    items: Array<{ key: string; label: string; section?: string }>;
    onReorder: (keys: string[]) => void;
  };
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const { sort, setSort, filter, setFilter, open, setOpen } = state;
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [moving, setMoving] = useState<string | null>(null);
  const [ordering, setOrdering] = useState<string | null>(null);
  const [orderingGroups, setOrderingGroups] = useState(false);
  // Erased lessons are left out of everything but the Erased filter.
  const erasedItems = useMemo(
    () =>
      groups
        .flatMap((group) => group.items)
        .filter((item) => item.erased)
        .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })),
    [groups]
  );
  const liveGroups = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.erased),
        orderItems: group.orderItems?.filter((item) => !item.erased),
      })),
    [groups]
  );
  const groupOf = useMemo(() => new Map(liveGroups.flatMap((group) => group.items.map((item) => [item.id, group.key] as const))), [liveGroups]);

  const all = useMemo(() => liveGroups.flatMap((group) => group.items), [liveGroups]);
  const editedCount = all.filter((item) => item.edited).length;
  const hiddenCount = all.filter((item) => item.hidden).length;
  const erasedCount = erasedItems.length;
  // A filter whose count has dropped to zero is no longer on offer.
  const activeFilter: Filter =
    (filter === 'edited' && editedCount === 0) || (filter === 'hidden' && hiddenCount === 0) || (filter === 'erased' && erasedCount === 0) ? 'all' : filter;

  const passes = (item: BuiltInItem) =>
    matchesQuery(item.title, query) && (activeFilter === 'all' || (activeFilter === 'edited' ? item.edited : item.hidden));

  const shownGroups = useMemo(
    () =>
      liveGroups
        .map((group) => ({ ...group, items: activeFilter === 'erased' ? [] : group.items.filter(passes) }))
        .filter((group) => group.items.length > 0 || (!query.trim() && activeFilter === 'all' && (group.orderItems?.length ?? 0) > 1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveGroups, query, activeFilter]
  );
  const flat = useMemo(
    () => shownGroups.flatMap((group) => group.items).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })),
    [shownGroups]
  );
  const shownIds = flat.map((item) => item.id);
  const chosen = shownIds.filter((id) => picked.has(id));
  const total = all.length;
  const searching = query.trim().length > 0 || activeFilter !== 'all';

  const confirmErase = (ids: string[], title: string) =>
    confirmDestructive(title, t('eraseConfirm', { count: ids.length }), () => {
      onSetErased?.(ids, true);
      setPicked(new Set());
    });

  // A lesson under the Erased filter: only bringing it back.
  const erasedRow = (item: BuiltInItem) => (
    <View key={item.id} style={[s.row, { borderTopColor: colors.divider }]}>
      {(item.thumb !== undefined || item.icon !== undefined) && <LessonThumb source={item.thumb} icon={item.icon} size={40} />}
      <View style={s.rowText}>
        <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
        {!!item.meta && <Text style={[s.rowMeta, { color: colors.muted }]}>{item.meta}</Text>}
      </View>
      <View style={s.rowActions}>
        <Button
          label={t('bringBack')}
          icon="restore-from-trash"
          variant="outline"
          small
          onPress={() => onSetErased?.([item.id], false)}
          accessibilityLabel={`${t('bringBack')}: ${item.title}`}
        />
      </View>
    </View>
  );

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const finishSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };

  // A group in "change the order" mode: arrows only, no other actions.
  const orderRow = (item: BuiltInItem, index: number, ids: string[], groupKey: string) => {
    const swap = (by: number) => {
      const next = [...ids];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      onReorder?.(groupKey, next);
    };
    return (
      <View key={item.id} style={[s.row, { borderTopColor: colors.divider, opacity: item.hidden ? 0.65 : 1 }]}>
        <Text style={[s.orderNumber, { color: colors.muted }]}>{index + 1}</Text>
        {(item.thumb !== undefined || item.icon !== undefined) && <LessonThumb source={item.thumb} icon={item.icon} size={40} />}
        <View style={s.rowText}>
          <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
          {(item.hidden || item.own) && (
            <View style={s.rowMetaLine}>
              {item.own && <Pill text={t('ownLessonPill')} tone="primary" />}
              {item.hidden && <Pill text={t('hiddenPill')} />}
            </View>
          )}
        </View>
        <View style={s.rowActions}>
          <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${item.title}`} disabled={index === 0} onPress={() => swap(-1)} />
          <IconButton icon="arrow-downward" label={`${t('moveDown')}: ${item.title}`} disabled={index === ids.length - 1} onPress={() => swap(1)} />
        </View>
      </View>
    );
  };

  const row = (item: BuiltInItem) => (
    <View key={item.id}>
    <View ref={rowRef(item.id)} style={[s.row, { borderTopColor: colors.divider, opacity: item.hidden ? 0.65 : 1 }]}>
      {selecting && (
        <Pressable onPress={() => toggle(item.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(item.id) }} accessibilityLabel={item.title}>
          <MaterialIcons name={picked.has(item.id) ? 'check-box' : 'check-box-outline-blank'} size={26} color={picked.has(item.id) ? colors.primary : colors.muted} />
        </Pressable>
      )}
      {(item.thumb !== undefined || item.icon !== undefined) && <LessonThumb source={item.thumb} icon={item.icon} size={40} />}
      <View style={s.rowText}>
        <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
        <View style={s.rowMetaLine}>
          {!!item.meta && <Text style={[s.rowMeta, { color: colors.muted }]}>{item.meta}</Text>}
          {item.edited && <Pill text={t('editedPill')} tone="primary" />}
          {item.hidden && <Pill text={t('hiddenPill')} />}
          {item.ownerOnly && <Pill text={t('ownerOnlyPill')} tone="warning" />}
        </View>
      </View>
      {!selecting && (
        <View style={s.rowActions}>
          <Button label={t('adjust')} onPress={() => onAdjust(item.id)} variant="outline" small accessibilityLabel={`${t('adjust')}: ${item.title}`} />
          {item.edited && (
            <IconButton
              icon="restore"
              label={`${t('restoreOriginal')}: ${item.title}`}
              onPress={() => confirmDestructive(t('restoreOriginal'), t('restoreConfirm'), () => onRestore(item.id))}
            />
          )}
          {onSetOwnerOnly && !item.locked && (
            <IconButton
              icon={item.ownerOnly ? 'lock' : 'lock-open'}
              label={`${item.ownerOnly ? t('shareWithTeachers') : t('keepForMine')}: ${item.title}`}
              selected={!!item.ownerOnly}
              onPress={() => onSetOwnerOnly([item.id], !item.ownerOnly)}
            />
          )}
          {move && (
            <IconButton
              icon="drive-file-move"
              label={`${t('moveLesson')}: ${item.title}`}
              selected={moving === item.id}
              onPress={() => setMoving(moving === item.id ? null : item.id)}
            />
          )}
          <IconButton
            icon={item.hidden ? 'visibility' : 'visibility-off'}
            label={`${item.hidden ? t('showToStudents') : t('hideFromStudents')}: ${item.title}`}
            onPress={() => onSetHidden([item.id], !item.hidden)}
          />
          {onSetErased && (
            <IconButton icon="delete-outline" label={`${t('eraseLesson')}: ${item.title}`} onPress={() => confirmErase([item.id], `${t('eraseLesson')}: ${item.title}`)} />
          )}
        </View>
      )}
    </View>
    {move && moving === item.id && !selecting && (
      <MovePanel
        title={item.title}
        current={groupOf.get(item.id) ?? ''}
        targets={move.targets}
        newLabel={move.newLabel}
        onMove={(target) => {
          move.onMove(item.id, target);
          setMoving(null);
        }}
        onCancel={() => setMoving(null)}
      />
    )}
    </View>
  );

  const countLabel = (count: number) => t(kind === 'chapters' ? 'chaptersCount' : 'lessonsCount', { count });

  return (
    <View style={s.section}>
      <SectionTitle title={title} count={total} />

      {selecting ? (
        <Card style={s.selectBar}>
          <Text style={[s.selectedText, { color: colors.text }]}>{t('selectedCount', { count: chosen.length })}</Text>
          <View style={s.selectButtons}>
            <Button label={t('selectAll')} onPress={() => setPicked(new Set(shownIds))} variant="ghost" small disabled={chosen.length === shownIds.length} />
            <Button label={t('bulkHide', { count: chosen.length })} onPress={() => onSetHidden(chosen, true)} variant="outline" small disabled={chosen.length === 0} />
            <Button label={t('bulkShow', { count: chosen.length })} onPress={() => onSetHidden(chosen, false)} variant="outline" small disabled={chosen.length === 0} />
            {onSetErased && (
              <Button label={t('bulkErase', { count: chosen.length })} onPress={() => confirmErase(chosen, t('eraseLesson'))} variant="outline" small disabled={chosen.length === 0} />
            )}
            {onSetOwnerOnly && (
              <>
                <Button label={t('bulkKeep', { count: chosen.length })} onPress={() => onSetOwnerOnly(chosen, true)} variant="outline" small disabled={chosen.length === 0} />
                <Button label={t('bulkShare', { count: chosen.length })} onPress={() => onSetOwnerOnly(chosen, false)} variant="outline" small disabled={chosen.length === 0} />
              </>
            )}
            <Button label={t('selectDone')} onPress={finishSelecting} small />
          </View>
        </Card>
      ) : (
        <View style={s.toolbar}>
          <SearchField value={query} onChangeText={onQueryChange} placeholder={filterPlaceholder} label={filterPlaceholder} clearLabel={t('close')} />
          <Segmented<'category' | 'az'>
            label={t('sortLabel')}
            value={sort}
            onChange={setSort}
            options={[
              { id: 'category', label: t('sortByCategory') },
              { id: 'az', label: t('sortAZ') },
            ]}
          />
          <Button label={t('selectMode')} onPress={() => setSelecting(true)} variant="outline" icon="check-box-outline-blank" />
          {groupOrder && groupOrder.items.length > 1 && (
            <Button
              label={orderingGroups ? t('selectDone') : t('orderCategories')}
              icon={orderingGroups ? undefined : 'swap-vert'}
              variant={orderingGroups ? undefined : 'outline'}
              onPress={() => setOrderingGroups((open) => !open)}
            />
          )}
        </View>
      )}

      {(editedCount > 0 || hiddenCount > 0 || erasedCount > 0) && (
        <View style={s.filters}>
          {editedCount > 0 && <FilterToggle label={`${t('editedPill')} (${editedCount})`} active={activeFilter === 'edited'} onPress={() => setFilter(activeFilter === 'edited' ? 'all' : 'edited')} />}
          {hiddenCount > 0 && <FilterToggle label={`${t('hiddenPill')} (${hiddenCount})`} active={activeFilter === 'hidden'} onPress={() => setFilter(activeFilter === 'hidden' ? 'all' : 'hidden')} />}
          {erasedCount > 0 && <FilterToggle label={`${t('erasedFilter')} (${erasedCount})`} active={activeFilter === 'erased'} onPress={() => setFilter(activeFilter === 'erased' ? 'all' : 'erased')} />}
        </View>
      )}

      {groupOrder && orderingGroups && !selecting && <GroupOrderPanel order={groupOrder} />}

      <InfoNote text={t('namesInFrench')} />
      {onSetOwnerOnly && <InfoNote text={t('keptBackNote')} />}

      {activeFilter === 'erased' ? (
        <>
          <InfoNote text={t('erasedNote')} />
          <Card style={s.listCard}>{erasedItems.filter((item) => matchesQuery(item.title, query)).map(erasedRow)}</Card>
        </>
      ) : flat.length === 0 ? (
        <Text style={[s.none, { color: colors.muted }]}>{t('nothingFound')}</Text>
      ) : sort === 'az' ? (
        <Card style={s.listCard}>{flat.map(row)}</Card>
      ) : (
        <Card style={s.listCard}>
          {shownGroups.map((group, index) => {
            const isOpen = searching || selecting || open.has(group.key);
            const ordered = group.orderItems ?? group.items;
            return (
              <AccordionRow
                key={group.key}
                title={group.title}
                preview={(group.items.length ? group.items : ordered).map((item) => item.title).join(', ')}
                countLabel={countLabel(group.items.length || ordered.length)}
                open={isOpen}
                last={index === shownGroups.length - 1}
                onToggle={() =>
                  setOpen((current) => {
                    const next = new Set(current);
                    if (next.has(group.key)) next.delete(group.key);
                    else next.add(group.key);
                    return next;
                  })
                }
              >
                {group.rename && onRenameGroup && <GroupRename group={group} onRename={onRenameGroup} />}
                {onReorder && !searching && !selecting && ordered.length > 1 && (
                  <View style={[s.orderBar, { borderTopColor: colors.divider }]}>
                    <Text style={[s.orderHint, { color: colors.secondaryText }]}>
                      {ordering === group.key ? t('orderHint') : ''}
                    </Text>
                    <Button
                      label={ordering === group.key ? t('selectDone') : t('changeOrder')}
                      icon={ordering === group.key ? undefined : 'swap-vert'}
                      variant={ordering === group.key ? undefined : 'outline'}
                      small
                      onPress={() => setOrdering(ordering === group.key ? null : group.key)}
                      accessibilityLabel={ordering === group.key ? t('selectDone') : `${t('changeOrder')}: ${group.title}`}
                    />
                  </View>
                )}
                {ordering === group.key && !searching && !selecting
                  ? ordered.map((item, i) => orderRow(item, i, ordered.map((entry) => entry.id), group.key))
                  : group.items.map(row)}
              </AccordionRow>
            );
          })}
        </Card>
      )}
    </View>
  );
}

// The name of a group (a level such as 6e), as students read it. The original name is what the app uses behind the scenes.
function GroupRename({ group, onRename }: { group: BuiltInGroup; onRename: (key: string, name: string | null) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const current = group.rename!.value;
  const original = group.rename!.original;
  const [value, setValue] = useState(current);
  const next = value.trim();
  const save = () => next && next !== current && onRename(group.key, next === original ? null : next);
  return (
    <View style={[s.renameRow, { borderTopColor: colors.divider }]}>
      <Text style={[s.renameLabel, { color: colors.secondaryText }]}>{t('levelNameLabel')}</Text>
      <View style={s.renameFields}>
        <TextInput
          value={value}
          onChangeText={setValue}
          onSubmitEditing={save}
          maxLength={60}
          placeholderTextColor={colors.muted}
          style={[formStyles.input, s.renameInput, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
          accessibilityLabel={`${t('levelNameLabel')}: ${original}`}
        />
        <Button label={t('save')} onPress={save} small disabled={!next || next === current} />
        {current !== original && (
          <Button
            label={t('restoreOriginal')}
            onPress={() => {
              setValue(original);
              onRename(group.key, null);
            }}
            variant="ghost"
            small
          />
        )}
      </View>
    </View>
  );
}

// The order of the categories as students see them. Within a section (a grammar level), first to last.
function GroupOrderPanel({ order }: { order: { items: Array<{ key: string; label: string; section?: string }>; onReorder: (keys: string[]) => void } }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const keys = order.items.map((item) => item.key);
  const swap = (index: number, by: number) => {
    const next = [...keys];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    order.onReorder(next);
  };
  let number = 0;
  return (
    <Card style={s.listCard}>
      <Text style={[s.orderHint, s.groupOrderHint, { color: colors.secondaryText }]}>{t('orderCategoriesHint')}</Text>
      {order.items.map((item, index) => {
        const before = order.items[index - 1];
        const after = order.items[index + 1];
        const newSection = !before || before.section !== item.section;
        number = newSection ? 1 : number + 1;
        return (
          <View key={item.key}>
            {newSection && item.section && <Text style={[s.sectionLabel, { color: colors.secondaryText }]}>{item.section}</Text>}
            <View style={[s.row, { borderTopColor: colors.divider }]}>
              <Text style={[s.orderNumber, { color: colors.muted }]}>{number}</Text>
              <View style={s.rowText}>
                <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{item.label}</Text>
              </View>
              <View style={s.rowActions}>
                <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${item.label}`} disabled={newSection} onPress={() => swap(index, -1)} />
                <IconButton
                  icon="arrow-downward"
                  label={`${t('moveDown')}: ${item.label}`}
                  disabled={!after || after.section !== item.section}
                  onPress={() => swap(index, 1)}
                />
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

// Where a lesson is moved: one of the existing groups, or a new one by name.
function MovePanel({
  title,
  current,
  targets,
  newLabel,
  onMove,
  onCancel,
}: {
  title: string;
  current: string;
  targets: Array<{ key: string; label: string }>;
  newLabel: string;
  onMove: (target: { key: string } | { newName: string }) => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [name, setName] = useState('');
  const typed = name.trim();
  return (
    <View style={[s.movePanel, { borderTopColor: colors.divider, backgroundColor: colors.primarySoft }]}>
      <Text style={[s.renameLabel, { color: colors.secondaryText }]}>{t('moveTo', { title })}</Text>
      <View style={s.moveChips} accessibilityRole="radiogroup" accessibilityLabel={t('moveTo', { title })}>
        {targets.map((target) => {
          const selected = target.key === current;
          return (
            <Pressable
              key={target.key}
              onPress={() => (selected ? onCancel() : onMove({ key: target.key }))}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[s.toggle, { borderColor: selected ? colors.primary : colors.inputBorder, backgroundColor: selected ? colors.card : colors.card }]}
            >
              <Text style={[s.toggleText, { color: selected ? colors.link : colors.text }]}>{selected ? `✓ ${target.label}` : target.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.renameFields}>
        <TextInput
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => typed && onMove({ newName: typed })}
          maxLength={60}
          placeholder={newLabel}
          placeholderTextColor={colors.muted}
          style={[formStyles.input, s.renameInput, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
          accessibilityLabel={newLabel}
        />
        <Button label={t('moveButton')} onPress={() => onMove({ newName: typed })} small disabled={!typed} />
        <Button label={t('cancel')} onPress={onCancel} variant="ghost" small />
      </View>
    </View>
  );
}

// A filter that is on or off: pressing it again clears it.
function FilterToggle({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      {...({ 'aria-pressed': active } as object)}
      style={[s.toggle, { borderColor: active ? colors.primary : colors.inputBorder, backgroundColor: active ? colors.primarySoft : colors.card }]}
    >
      <Text style={[s.toggleText, { color: active ? colors.link : colors.secondaryText }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  section: { gap: 14 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { minHeight: 44, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: 'center' },
  toggleText: { fontSize: 14, fontWeight: '700' },
  selectBar: { gap: 10, padding: 14 },
  selectedText: { fontSize: 15, fontWeight: '800' },
  selectButtons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  renameRow: { gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  renameLabel: { fontSize: 13, fontWeight: '700' },
  renameFields: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  renameInput: { flex: 1, minWidth: 160 },
  none: { fontSize: 15, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 4, borderTopWidth: StyleSheet.hairlineWidth, flexWrap: 'wrap' },
  rowText: { flex: 1, flexBasis: 180, minWidth: 0, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMetaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  rowMeta: { fontSize: 13 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingHorizontal: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  orderHint: { flex: 1, minWidth: 160, fontSize: 13, fontWeight: '600' },
  orderNumber: { width: 24, textAlign: 'right', fontSize: 14, fontWeight: '800' },
  movePanel: { gap: 8, padding: 12, borderTopWidth: StyleSheet.hairlineWidth, borderRadius: 8, marginBottom: 6 },
  moveChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  groupOrderHint: { paddingHorizontal: 14, paddingVertical: 10 },
  sectionLabel: { fontSize: 13, fontWeight: '800', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
});
