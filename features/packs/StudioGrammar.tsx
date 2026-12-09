import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { styles as formStyles } from './studioStyles';
import { GRAMMAR_LEVELS, grammarCategories } from '../../content/lessons/grammarRegistry';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { emptyBuiltInEdits, type BuiltInEdits, type GrammarEdit } from '../lessons/builtInEditsSchema';
import { builtInLessonToForm } from '../grammar/builtInGrammarDraft';
import { emptyGrammarForm, lessonToForm, type GrammarForm } from '../grammar/grammarDraft';
import type { PackDraft } from './teacherPackLogic';
import { matchesQuery } from './searchLogic';
import { grammarIsEdited, moveVisible, splitGrammar, withoutGrammarAppCopies } from './promotedLogic';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { buildGrammarCatalog } from '../grammar/customGrammarStorage';
import { layoutOf, setErasedFor, setHiddenFor, setOwnerOnlyFor, setPositions, withoutEmpty } from './builtInEditHelpers';
import { addedGrammarTopics, arrangeGrammarLevels, orderGrammarTopics, topicOrderKey } from '../lessons/builtInEdits';
import type { RegisterEditor } from './studioEditor';
import { BuiltInSection, useBuiltInListState, type BuiltInGroup } from './StudioBuiltInList';
import { GrammarLessonEditor } from './StudioGrammarEditor';
import { LessonThumb, lessonImageSource, useReturnToRow } from './StudioParts';
import { Button, Card, EmptyState, IconButton, InfoNote, PageHeader, SectionTitle } from './StudioUI';
import { useStudioText } from './studioText';

type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

type View_ = { kind: 'list' } | { kind: 'own'; form: GrammarForm } | { kind: 'adjust'; id: string };

// A lesson of Ellie's, with the level and topic it is listed under.
type BuiltInEntry = { lesson: any; level: string; topic: string };

// The Grammar page of the original Ellie: the lessons the owner wrote, and Ellie's own, which can be edited or hidden.
// Editing one of Ellie's lessons saves a Studio lesson with the same id: the app shows it in place of the original,
// and "Restore the original" deletes it.
export function GrammarPage({
  draft,
  onChange,
  accent,
  onEditStart,
  register,
  newRequest,
  onNewHandled,
  query,
  onQueryChange,
  showNewButton,
  promoted = promotedGrammarLessons,
}: {
  draft: Draft;
  onChange: OnChange;
  accent: string;
  // Lessons already promoted into the app (they count as Ellie's own).
  promoted?: any[];
  onEditStart: () => void;
  register: RegisterEditor;
  newRequest: boolean;
  onNewHandled: () => void;
  query: string;
  onQueryChange: (text: string) => void;
  showNewButton: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const allLessons = draft.grammarLessons ?? [];
  const edits: BuiltInEdits = draft.builtInEdits ?? emptyBuiltInEdits();
  // Ellie's lessons: the built-in ones and the promoted ones, as the app lists them.
  const catalog = useMemo(() => buildGrammarCatalog([], emptyBuiltInEdits()).categories as typeof grammarCategories, []);
  const builtInLessons = useMemo(() => {
    const byId = new Map<string, BuiltInEntry>();
    catalog.forEach((level) =>
      level.subcategories.forEach((sub) =>
        sub.lessons.forEach((lesson: any) => {
          // The irregular verb lists are vocabulary, not grammar text: nothing to edit here.
          if (lesson.id != null && lesson.practiceType !== 'vocabulary') byId.set(String(lesson.id), { lesson, level: level.group, topic: sub.title });
        })
      )
    );
    return byId;
  }, [catalog]);

  // The owner's lessons the app does not hold yet; the ones it holds word for word are listed under Ellie's lessons.
  const split = useMemo(() => splitGrammar(allLessons, promoted), [allLessons, promoted]);
  const inApp = split.inApp;
  // A lesson of the owner's with the id of one of Ellie's is Ellie's lesson, edited: it is listed there, not here.
  const edited = useMemo(() => new Map(split.yours.filter((lesson) => builtInLessons.has(lesson.id)).map((lesson) => [lesson.id, lesson])), [split.yours, builtInLessons]);
  const lessons = useMemo(() => split.yours.filter((lesson) => !edited.has(lesson.id)), [split.yours, edited]);
  const yoursIds = useMemo(() => new Set(lessons.map((lesson) => lesson.id)), [lessons]);
  // A promoted lesson that is hidden loses its live copy: the app lets the copy win otherwise.
  const withoutCopies = (ids: string[]): Partial<Draft> => {
    const next = withoutGrammarAppCopies(allLessons, ids, promoted);
    return next.length === allLessons.length ? {} : { grammarLessons: next };
  };
  // Lessons promoted from Studio are always kept for the original Ellie.
  const promotedGrammarIds = useMemo(() => new Set(promoted.map((lesson: any) => String(lesson.id))), [promoted]);
  const [view, setViewState] = useState<View_>({ kind: 'list' });
  const editingId = view.kind === 'own' ? view.form.id : view.kind === 'adjust' ? view.id : null;
  const rowRef = useReturnToRow(editingId);
  const listState = useBuiltInListState();
  // Opening an editor starts at its top, not wherever the list was scrolled to.
  const setView = (next: View_) => {
    setViewState(next);
    if (next.kind !== 'list') onEditStart();
  };
  const newLesson = () => setView({ kind: 'own', form: emptyGrammarForm(GRAMMAR_LEVELS[0]) });

  useEffect(() => {
    if (!newRequest) return;
    newLesson();
    onNewHandled();
    // Only the request matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newRequest]);

  // Topics the owner added; they show to students once they have a lesson.
  const addedTopics = useMemo(() => addedGrammarTopics(edits.grammar, GRAMMAR_LEVELS), [edits.grammar]);

  // The topics as students see them after the owner's moves.
  const arranged = useMemo(() => arrangeGrammarLevels(catalog, edits.grammar), [catalog, edits.grammar]);
  // Where each lesson is listed now, to offer a new topic in the same level.
  const placeOf = useMemo(() => {
    const byId = new Map<string, { level: string; topic: string }>();
    arranged.forEach((level) => level.subcategories.forEach((sub) => sub.lessons.forEach((lesson: any) => byId.set(String(lesson.id), { level: level.group, topic: sub.title }))));
    return byId;
  }, [arranged]);
  const moveTargets = useMemo(() => {
    const seen = new Set<string>();
    return [...arranged, ...catalog].flatMap((level) =>
      level.subcategories.flatMap((sub) => {
        const key = `${level.group}/${sub.title}`;
        if (seen.has(key.toLowerCase())) return [];
        seen.add(key.toLowerCase());
        return [{ key, label: `${level.group} · ${sub.title}` }];
      })
    ).concat(
      addedTopics.flatMap((item) => {
        const key = `${item.level}/${item.topic}`;
        if (seen.has(key.toLowerCase())) return [];
        seen.add(key.toLowerCase());
        return [{ key, label: `${item.level} · ${item.topic}` }];
      }),
      // The topics made by your own Studio lessons.
      allLessons.flatMap((lesson) => {
        const key = `${lesson.level}/${lesson.topic}`;
        if (!lesson.level || !lesson.topic || seen.has(key.toLowerCase())) return [];
        seen.add(key.toLowerCase());
        return [{ key, label: `${lesson.level} · ${lesson.topic}` }];
      })
    );
  }, [arranged, catalog, allLessons, addedTopics]);
  const moveLesson = (id: string, target: { key: string } | { newName: string }) => {
    const here = placeOf.get(id) ?? { level: builtInLessons.get(id)?.level ?? '', topic: '' };
    const level = 'key' in target ? target.key.slice(0, target.key.indexOf('/')) : here.level;
    const topic = 'key' in target ? target.key.slice(target.key.indexOf('/') + 1) : target.newName.trim();
    const original = builtInLessons.get(id);
    const back = !!original && original.level === level && original.topic.toLowerCase() === topic.toLowerCase();
    onChange({
      builtInEdits: {
        ...edits,
        grammar: withoutEmpty(edits.grammar, id, { ...(edits.grammar[id] ?? {}), level: back ? undefined : level, topic: back ? undefined : topic, position: undefined }),
      },
    });
  };

  // Every topic students see, level by level and in their order; topics made only by your own lessons come
  // at the end of their level, as in the app, until you order them.
  const topicOrder = useMemo(() => {
    const levels = arranged.map((level) => {
      const known = new Set(level.subcategories.map((sub) => sub.title.toLowerCase()));
      const own: Array<{ title: string; lessons: any[] }> = [];
      lessons.forEach((lesson) => {
        const topic = String(lesson.topic ?? '').trim();
        if (lesson.level !== level.group || !topic || known.has(topic.toLowerCase())) return;
        known.add(topic.toLowerCase());
        own.push({ title: topic, lessons: [] });
      });
      addedTopics.forEach((item) => {
        if (item.level !== level.group || known.has(item.topic.toLowerCase())) return;
        known.add(item.topic.toLowerCase());
        own.push({ title: item.topic, lessons: [] });
      });
      return { ...level, subcategories: [...level.subcategories, ...own] };
    });
    const items = orderGrammarTopics(levels, edits.grammar).flatMap((level) =>
      level.subcategories.map((sub) => ({ key: `${level.group}/${sub.title}`, label: sub.title, section: level.group }))
    );
    return {
      items,
      onReorder: (keys: string[]) => {
        const bySection = new Map<string, string[]>();
        keys.forEach((key) => {
          const level = key.slice(0, key.indexOf('/'));
          const topic = key.slice(key.indexOf('/') + 1);
          bySection.set(level, [...(bySection.get(level) ?? []), topicOrderKey(level, topic)]);
        });
        let grammar = edits.grammar;
        bySection.forEach((ids) => {
          grammar = setPositions(grammar, ids);
        });
        onChange({ builtInEdits: { ...edits, grammar } });
      },
    };
    // onChange and edits change together with edits.grammar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arranged, lessons, edits.grammar, addedTopics]);

  const groups = useMemo<BuiltInGroup[]>(
    () =>
      orderGrammarTopics(arranged, edits.grammar).flatMap((level) =>
        level.subcategories.map((sub) => ({
          key: `${level.group}/${sub.title}`,
          title: sub.title,
          items: sub.lessons
            .filter((lesson: any) => builtInLessons.has(String(lesson.id)))
            .map((lesson: any) => {
              const id = String(lesson.id);
              const edit = edits.grammar[id];
              const copy = edited.get(id);
              const shown = copy ?? lesson;
              const exercises =
                (Array.isArray(shown.exercises) ? shown.exercises.length : 0) +
                (Array.isArray(shown.reorderExercises) ? shown.reorderExercises.length : 0) +
                (Array.isArray(shown.translateExercises) ? shown.translateExercises.length : 0);
              const original = builtInLessons.get(id);
              const moved = !!edit?.topic && !!original && `${original.level}/${original.topic}` !== `${level.group}/${sub.title}`;
              const meta = [
                exercises > 0 ? t('builtInMetaExercises', { count: exercises }) : '',
                moved ? t('movedFrom', { name: `${original!.level} · ${original!.topic}` }) : '',
              ].filter(Boolean).join(' · ');
              return {
                id,
                title: copy?.title ?? edit?.title ?? String(lesson.title),
                meta: meta || undefined,
                hidden: !!edit?.hidden,
                erased: !!edit?.erased,
                edited: !!copy || grammarIsEdited(edit, lesson),
                ownerOnly: !!edit?.ownerOnly || promotedGrammarIds.has(id),
                locked: promotedGrammarIds.has(id),
                thumb: lessonImageSource(copy?.imageUrl || edit?.imageUrl || lesson.imageUrl),
                icon: 'spellcheck',
              };
            }),
        }))
      ),
    [arranged, builtInLessons, edited, edits.grammar, promotedGrammarIds, t]
  );

  if (view.kind === 'own') {
    return (
      <GrammarLessonEditor
        initial={view.form}
        lessons={allLessons}
        extraTopics={addedTopics}
        accent={accent}
        register={register}
        onClose={() => setViewState({ kind: 'list' })}
      />
    );
  }

  if (view.kind === 'adjust') {
    const entry = builtInLessons.get(view.id);
    if (entry) {
      const id = view.id;
      const current = edits.grammar[id];
      // Starts from the copy Studio already holds (an earlier edit, or the live copy of a promoted lesson), else from the original.
      const copy = allLessons.find((lesson) => lesson.id === id);
      const initial = copy ? lessonToForm(copy) : builtInLessonToForm(entry.lesson, { level: entry.level, topic: entry.topic }, current);
      return (
        <GrammarLessonEditor
          initial={initial}
          lessons={allLessons}
          accent={accent}
          register={register}
          builtIn
          // The copy carries the title, description and picture now: older edits of them would only confuse.
          onSaved={() => {
            // Where the lesson is listed and its place there stay as they are.
            const kept: GrammarEdit = { ...layoutOf(current) };
            if (current?.hidden) kept.hidden = true;
            if (current?.ownerOnly) kept.ownerOnly = true;
            return { builtInEdits: { ...edits, grammar: withoutEmpty(edits.grammar, id, kept) } };
          }}
          onClose={() => setViewState({ kind: 'list' })}
        />
      );
    }
  }

  const visible = lessons.map((lesson, index) => ({ lesson, index })).filter(({ lesson }) => matchesQuery(lesson.title, query));

  return (
    <View style={s.page}>
      <PageHeader
        title={t('navOwnerGrammar')}
        description={t('grammarPageDesc')}
        action={showNewButton ? <Button label={t('newGrammarLesson')} icon="add" onPress={newLesson} /> : undefined}
      />

      <View style={s.section}>
        <SectionTitle title={t('grammarWriteTitle')} count={lessons.length} />
        {inApp.length > 0 && (
          <>
            <InfoNote text={t('copiesInApp', { count: inApp.length })} />
            <Button
              label={t('clearInApp', { count: inApp.length })}
              variant="outline"
              small
              style={s.alignStart}
              onPress={() => confirmDestructive(t('clearInAppTitle'), t('clearInAppBody'), () => onChange({ grammarLessons: withoutGrammarAppCopies(allLessons, inApp.map((lesson) => lesson.id), promoted) }))}
            />
          </>
        )}
        {lessons.length === 0 ? (
          <EmptyState icon="edit-note" title={t('emptyGrammarTitle')} body={t('emptyGrammarBody')} actionLabel={t('emptyGrammarAction')} onAction={newLesson} />
        ) : visible.length === 0 ? (
          <Text style={[s.none, { color: colors.muted }]}>{t('nothingFound')}</Text>
        ) : (
          <Card style={s.listCard}>
            {visible.map(({ lesson, index }) => (
              <View key={lesson.id} ref={rowRef(lesson.id)} style={[s.row, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                <LessonThumb source={lessonImageSource(lesson.imageUrl)} icon="spellcheck" size={44} />
                <View style={s.rowText}>
                  <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{lesson.title}</Text>
                  <Text style={[s.rowMeta, { color: colors.muted }]}>
                    {lesson.level} · {lesson.topic} · {t('exerciseCount', { count: lesson.exercises.length + (lesson.reorderExercises?.length ?? 0) + lesson.translateExercises.length })}
                  </Text>
                </View>
                <View style={s.rowActions}>
                  <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${lesson.title}`} disabled={index === 0} onPress={() => onChange({ grammarLessons: moveVisible(allLessons, lesson.id, -1, (item) => yoursIds.has(item.id)) })} />
                  <IconButton icon="arrow-downward" label={`${t('moveDown')}: ${lesson.title}`} disabled={index === lessons.length - 1} onPress={() => onChange({ grammarLessons: moveVisible(allLessons, lesson.id, 1, (item) => yoursIds.has(item.id)) })} />
                  <Button label={t('edit')} variant="outline" small onPress={() => setView({ kind: 'own', form: lessonToForm(lesson) })} accessibilityLabel={`${t('edit')}: ${lesson.title}`} />
                  <IconButton icon="delete-outline" label={`${t('remove')}: ${lesson.title}`} onPress={() => onChange({ grammarLessons: allLessons.filter((item) => item.id !== lesson.id) })} />
                </View>
              </View>
            ))}
          </Card>
        )}
      </View>

      <NewTopic
        added={addedTopics}
        inUse={(level, topic) => topicOrder.items.some((item) => item.section === level && item.label.toLowerCase() === topic.toLowerCase())}
        hasLessons={(level, topic) =>
          arranged.some((item) => item.group === level && item.subcategories.some((sub) => sub.title.toLowerCase() === topic.toLowerCase())) ||
          allLessons.some((lesson) => lesson.level === level && lesson.topic.toLowerCase() === topic.toLowerCase())
        }
        onAdd={(level, topic) =>
          onChange({ builtInEdits: { ...edits, grammar: withoutEmpty(edits.grammar, topicOrderKey(level, topic), { title: topic }) } })
        }
        onRemove={(key) => onChange({ builtInEdits: { ...edits, grammar: withoutEmpty(edits.grammar, key, null) } })}
      />

      <BuiltInSection
        title={t('builtInLessonsTitle')}
        kind="lessons"
        groups={groups}
        query={query}
        onQueryChange={onQueryChange}
        filterPlaceholder={t('filterLessons')}
        rowRef={rowRef}
        state={listState}
        onAdjust={(id) => setView({ kind: 'adjust', id })}
        onSetHidden={(ids, hidden) => onChange({ builtInEdits: { ...edits, grammar: setHiddenFor(edits.grammar, ids, hidden) }, ...withoutCopies(ids) })}
        onSetErased={(ids, erased) => onChange({ builtInEdits: { ...edits, grammar: setErasedFor(edits.grammar, ids, erased) }, ...withoutCopies(ids) })}
        onSetOwnerOnly={(ids, ownerOnly) => onChange({ builtInEdits: { ...edits, grammar: setOwnerOnlyFor(edits.grammar, ids, ownerOnly) } })}
        move={{ targets: moveTargets, newLabel: t('newTopicName'), onMove: moveLesson }}
        onReorder={(_key, ids) => onChange({ builtInEdits: { ...edits, grammar: setPositions(edits.grammar, ids) } })}
        groupOrder={topicOrder}
        onRestore={(id) =>
          onChange({
            builtInEdits: { ...edits, grammar: withoutEmpty(edits.grammar, id, layoutOf(edits.grammar[id])) },
            // The edited copy goes, so the original shows again.
            ...(allLessons.some((lesson) => lesson.id === id) ? { grammarLessons: allLessons.filter((lesson) => lesson.id !== id) } : {}),
          })
        }
      />
    </View>
  );
}

// "New topic": a topic inside a level, before any lesson is in it. It shows to students once it has one.
function NewTopic({
  added,
  inUse,
  hasLessons,
  onAdd,
  onRemove,
}: {
  added: Array<{ key: string; level: string; topic: string }>;
  inUse: (level: string, topic: string) => boolean;
  hasLessons: (level: string, topic: string) => boolean;
  onAdd: (level: string, topic: string) => void;
  onRemove: (key: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<string>(GRAMMAR_LEVELS[0]);
  const [name, setName] = useState('');
  const typed = name.trim();
  const taken = !!typed && inUse(level, typed);
  const empty = added.filter((item) => !hasLessons(item.level, item.topic));

  return (
    <View style={s.section}>
      <SectionTitle title={t('topicsTitle')} />
      <InfoNote text={t('newTopicHelp')} />
      {empty.length > 0 && (
        <Card style={s.listCard}>
          {empty.map((item, index) => (
            <View key={item.key} style={[s.row, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
              <View style={s.rowText}>
                <Text style={[s.rowTitle, { color: colors.text }]}>{item.topic}</Text>
                <Text style={[s.rowMeta, { color: colors.muted }]}>{`${item.level} · ${t('topicNoLesson')}`}</Text>
              </View>
              <IconButton icon="delete-outline" label={`${t('remove')}: ${item.topic}`} onPress={() => onRemove(item.key)} />
            </View>
          ))}
        </Card>
      )}
      {open ? (
        <Card>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('levelLabel')} style={s.levelChips}>
            {GRAMMAR_LEVELS.map((item) => (
              <Button key={item} label={item} small variant={item === level ? undefined : 'outline'} onPress={() => setLevel(item)} />
            ))}
          </View>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={60}
            placeholder={t('topicLabel')}
            placeholderTextColor={colors.muted}
            style={[formStyles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
            accessibilityLabel={t('topicLabel')}
          />
          {taken && <Text style={[s.rowMeta, { color: colors.muted }]}>{t('topicExists')}</Text>}
          <View style={s.topicButtons}>
            <Button
              label={t('addTopic')}
              small
              disabled={!typed || taken}
              onPress={() => {
                onAdd(level, typed);
                setName('');
                setOpen(false);
              }}
            />
            <Button label={t('cancel')} small variant="ghost" onPress={() => setOpen(false)} />
          </View>
        </Card>
      ) : (
        <Button label={t('newTopic')} icon="add" variant="outline" small style={s.alignStart} onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  levelChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  topicButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  page: { gap: 24 },
  section: { gap: 14 },
  none: { fontSize: 15, paddingVertical: 8 },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, flexWrap: 'wrap' },
  rowText: { flex: 1, flexBasis: 200, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMeta: { fontSize: 13 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  alignStart: { alignSelf: 'flex-start' },
});
