import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { fetchOriginalHistory, type DailyOpens } from './teacherPackApi';
import { toggleLibraryCategory, toggleLibraryId, type PackDraft } from './teacherPackLogic';
import { filterGrammarCategories, teacherLibraryCategories } from './packLibrary';
import { useKeptForOwner } from './studioOwnerOnly';
import StudioHistoryChart from './StudioHistoryChart';
import { fillDailySeries } from './historySeries';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import { LessonPreviewModal, LessonRow } from './StudioParts';
import { Button, Card, PageHeader, Pill, SearchField, SectionTitle, Segmented } from './StudioUI';

export type Section =
  | 'home'
  | 'library'
  | 'mine'
  | 'chapters'
  | 'grammar'
  | 'teachers'
  | 'leaderboard'
  | 'students'
  // The owner's grammar page.
  | 'ownerGrammar';
type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

// ---- Lesson library ------------------------------------------------------------------------

// The lessons Ellie offers, group by group: tick single lessons or a whole group, and preview the words. `openFirst` shows the
// first group open (a teacher who has chosen nothing yet would otherwise see only closed groups).
export function LibraryList({ draft, onChange, accent, openFirst = false }: { draft: Draft; onChange: OnChange; accent: string; openFirst?: boolean }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  // What a teacher can choose from: Ellie's lessons, without the ones kept for the original Ellie.
  const kept = useKeptForOwner();
  const libraryCategories = useMemo(() => teacherLibraryCategories(vocabularyCategories, kept.vocabulary), [kept.vocabulary]);
  const libraryTotal = useMemo(() => libraryCategories.reduce((sum, category) => sum + category.lessons.length, 0), [libraryCategories]);
  const [query, setQuery] = useState('');
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(
    () =>
      new Set(
        libraryCategories
          .filter((category, index) => !(openFirst && index === 0) && !category.lessons.some((lesson: any) => draft.libraryIds.includes(String(lesson.id))))
          .map((category) => category.title)
      )
  );
  const [previewLesson, setPreviewLesson] = useState<any | null>(null);
  const needle = query.trim().toLowerCase();

  const categories = useMemo(
    () =>
      libraryCategories
        .map((category) => ({
          ...category,
          visible: category.lessons.filter(
            (lesson: any) =>
              (!onlyChosen || draft.libraryIds.includes(String(lesson.id))) &&
              (!needle ||
                String(lesson.title).toLowerCase().includes(needle) ||
                String(lesson.description ?? '').toLowerCase().includes(needle))
          ),
        }))
        .filter((category) => category.visible.length > 0),
    [libraryCategories, needle, onlyChosen, draft.libraryIds]
  );

  return (
    <View style={g.page}>
      <View style={g.toolbar}>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('searchLessons')} label={t('searchLessons')} clearLabel={t('close')} />
        <Segmented<'all' | 'chosen'>
          label={t('libTitle')}
          value={onlyChosen ? 'chosen' : 'all'}
          onChange={(next) => setOnlyChosen(next === 'chosen')}
          options={[
            { id: 'all', label: t('filterAll', { count: libraryTotal }) },
            { id: 'chosen', label: t('filterChosen', { count: draft.libraryIds.length }) },
          ]}
        />
      </View>

      {categories.map((category) => {
        const ids = category.lessons.map((lesson: any) => String(lesson.id));
        const picked = ids.filter((id) => draft.libraryIds.includes(id)).length;
        const isOpen = needle || onlyChosen ? true : !closed.has(category.title);
        return (
          <Card key={category.title} style={g.categoryCard}>
            <View style={[g.categoryHeader, isOpen && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
              <Pressable
                onPress={() =>
                  setClosed((current) => {
                    const next = new Set(current);
                    if (next.has(category.title)) next.delete(category.title);
                    else next.add(category.title);
                    return next;
                  })
                }
                style={g.categoryTitleButton}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
              >
                <MaterialIcons name={isOpen ? 'expand-more' : 'chevron-right'} size={24} color={colors.secondaryText} />
                <Text style={[g.categoryTitle, { color: colors.text }]} numberOfLines={2}>{category.title}</Text>
                <Pill text={t('countOf', { count: picked, total: ids.length })} tone={picked ? 'primary' : 'neutral'} />
              </Pressable>
              <Button
                label={picked === ids.length ? t('clearAll') : t('selectAll')}
                variant={picked === ids.length ? 'ghost' : 'outline'}
                small
                onPress={() => onChange({ libraryIds: toggleLibraryCategory(draft.libraryIds, ids) })}
              />
            </View>
            {isOpen && (
              <View>
                {category.visible.map((lesson: any, index: number) => (
                  <LessonRow
                    key={String(lesson.id)}
                    lesson={lesson}
                    last={index === category.visible.length - 1}
                    checked={draft.libraryIds.includes(String(lesson.id))}
                    onToggle={() => onChange({ libraryIds: toggleLibraryId(draft.libraryIds, String(lesson.id)) })}
                    onPreview={() => setPreviewLesson(lesson)}
                  />
                ))}
              </View>
            )}
          </Card>
        );
      })}
      {categories.length === 0 && (
        <Card>
          <Text style={[g.empty, { color: colors.secondaryText }]}>{onlyChosen && !needle ? t('noneChosen') : t('noMatch')}</Text>
        </Card>
      )}

      <LessonPreviewModal
        lesson={previewLesson}
        chosen={!!previewLesson && draft.libraryIds.includes(String(previewLesson.id))}
        onToggle={() => previewLesson && onChange({ libraryIds: toggleLibraryId(draft.libraryIds, String(previewLesson.id)) })}
        onClose={() => setPreviewLesson(null)}
        accent={accent}
      />
    </View>
  );
}

export function LibraryPicker({ draft, onChange, accent }: { draft: Draft; onChange: OnChange; accent: string }) {
  const { t } = useStudioText();
  return (
    <View style={g.page}>
      <PageHeader title={t('libTitle')} description={t('libSubtitle')} />
      <LibraryList draft={draft} onChange={onChange} accent={accent} />
    </View>
  );
}

// ---- Original Ellie overview ---------------------------------------------------------------

// "without an account (with an account)", e.g. "34 (4)".
const formatOpens = ({ opens, accounts }: { opens: number; accounts?: number }) => {
  const withAccount = Math.min(accounts ?? 0, opens);
  return `${opens - withAccount} (${withAccount})`;
};

// "N openings in the last 7 days", one bar per day (exactly those 7 days) and the day's number under
// each bar: how many times Ellie was opened on a device. When the days say how many openings came
// from a signed-in account (original Ellie), each bar is split: accent = with an account, grey = without.
// bare: no card, title or note, to sit inside another card (the owner's list of teachers).
export function UsageStats({
  stats,
  accent,
  title,
  none,
  bare = false,
}: {
  stats: DailyOpens[];
  accent: string;
  title: string;
  none: string;
  bare?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const week = stats.slice(-7);
  const weekTotal = week.reduce((sum, day) => sum + day.opens, 0);
  const maxOpens = Math.max(1, ...week.map((day) => day.opens));
  const splitByAccount = week.some((day) => day.accounts !== undefined);
  const weekAccounts = week.reduce((sum, day) => sum + (day.accounts ?? 0), 0);

  return (
    <View style={bare ? { gap: 8 } : [styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {!bare && <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>}
      {weekTotal === 0 ? (
        <Text style={[styles.body, { color: colors.secondaryText }]}>{none}</Text>
      ) : (
        <>
          <Text style={[styles.linkText, { color: colors.text }]}>{t('statsWeek', { count: weekTotal })}</Text>
          <View style={[styles.statBars, splitByAccount && { height: 100 }]}>
            {week.map((day) => {
              const height = Math.max(2, Math.round((day.opens / maxOpens) * 64));
              const withAccount = splitByAccount ? Math.round((Math.min(day.accounts ?? 0, day.opens) / Math.max(1, day.opens)) * height) : height;
              return (
                <View key={day.day} style={styles.statColumn} accessibilityLabel={`${day.day}: ${day.opens}${splitByAccount ? ` (${day.accounts ?? 0})` : ''}`}>
                  <Text style={[styles.statCount, splitByAccount && styles.statCountSplit, { color: colors.text }]}>
                    {splitByAccount ? formatOpens(day) : day.opens}
                  </Text>
                  <View style={[styles.statBar, { height }]}>
                    {withAccount < height && <View style={{ flex: 1, backgroundColor: colors.border }} />}
                    {withAccount > 0 && <View style={{ height: withAccount, backgroundColor: accent }} />}
                  </View>
                </View>
              );
            })}
          </View>
          <View style={styles.statLabels}>
            {week.map((day) => (
              <View key={day.day} style={styles.statColumn}>
                <Text style={[styles.statDay, { color: colors.secondaryText }]}>{`${day.day.slice(8, 10)}/${day.day.slice(5, 7)}`}</Text>
              </View>
            ))}
          </View>
          {splitByAccount && (
            <View style={styles.statLegend}>
              <View style={styles.statLegendItem}>
                <View style={[styles.statSwatch, { backgroundColor: accent }]} />
                <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('statsWithAccount', { count: weekAccounts })}</Text>
              </View>
              <View style={styles.statLegendItem}>
                <View style={[styles.statSwatch, { backgroundColor: colors.border }]} />
                <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('statsNoAccount', { count: weekTotal - weekAccounts })}</Text>
              </View>
            </View>
          )}
        </>
      )}
      {!bare && <Text style={[styles.body, { color: colors.secondaryText }]}>{t('statsNote')}</Text>}
    </View>
  );
}

const HISTORY_PAGE = 30;

// Every day on record for the original Ellie: a total per month, then the days newest first.
// Loaded only when opened, so the home page stays light.
// `embedded`: shown inside a sheet that has its own title, so it opens at once and has no card or button of its own.
export function OriginalHistory({ accent, embedded = false }: { accent: string; embedded?: boolean }) {
  const { colors } = useTheme();
  const { t, language } = useStudioText();
  const [isOpen, setIsOpen] = useState(embedded);
  const [days, setDays] = useState<DailyOpens[] | null>(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState(HISTORY_PAGE);
  const [view, setView] = useState<'bars' | 'line'>('bars');
  const [range, setRange] = useState<30 | 90 | 'all'>(30);

  const load = async () => {
    setError('');
    try {
      setDays(await fetchOriginalHistory());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    }
  };
  const toggle = async () => {
    const next = !isOpen;
    setIsOpen(next);
    if (!next || days) return;
    await load();
  };
  useEffect(() => {
    if (embedded) void load();
    // Loaded once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasAccounts = !!days && days.some((day) => day.accounts !== undefined);
  const months = useMemo(() => {
    const byMonth = new Map<string, { opens: number; accounts: number }>();
    (days ?? []).forEach((day) => {
      const key = day.day.slice(0, 7);
      const entry = byMonth.get(key) ?? { opens: 0, accounts: 0 };
      entry.opens += day.opens;
      entry.accounts += day.accounts ?? 0;
      byMonth.set(key, entry);
    });
    return [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 24);
  }, [days]);

  const monthLabel = (key: string) => {
    const date = new Date(`${key}-01T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? key : date.toLocaleDateString(language, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  };
  const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

  // One horizontal bar per month or day: grey = without an account, accent = with one, and the
  // numbers read "without (with)". Bars share a scale within their own list.
  const barRow = (key: string, label: string, opens: number, accounts: number, max: number, bold = false) => {
    const length = `${Math.max(1, Math.round((opens / Math.max(1, max)) * 100))}%` as `${number}%`;
    const withShare = hasAccounts && opens > 0 ? `${Math.round((Math.min(accounts, opens) / opens) * 100)}%` as `${number}%` : '0%';
    return (
      <View key={key} style={[styles.historyRow, { borderColor: colors.border }]} accessibilityLabel={`${label}: ${hasAccounts ? formatOpens({ opens, accounts }) : opens}`}>
        <Text style={[styles.historyDay, { color: colors.text }, bold && styles.historyBold]}>{label}</Text>
        <View style={styles.historyTrack}>
          <View style={[styles.historyFill, { width: length, backgroundColor: hasAccounts ? colors.border : accent }]}>
            {hasAccounts && <View style={{ width: withShare, height: '100%', backgroundColor: accent }} />}
          </View>
        </View>
        <Text style={[styles.historyValue, { color: colors.text }]}>{hasAccounts ? formatOpens({ opens, accounts }) : opens}</Text>
      </View>
    );
  };
  const shownDays = (days ?? []).slice(0, shown);
  const monthMax = Math.max(1, ...months.map(([, month]) => month.opens));
  const dayMax = Math.max(1, ...shownDays.map((day) => day.opens));

  return (
    <View style={embedded ? { gap: 12 } : [styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {!embedded && <Text style={[styles.cardTitle, { color: colors.text }]}>{t('historyTitle')}</Text>}
      {!embedded && (
        <Pressable
          onPress={toggle}
          style={[styles.smallButton, { borderColor: colors.border, alignSelf: 'flex-start' }]}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
        >
          <Text style={[styles.chipText, { color: colors.text }]}>{isOpen ? t('historyHide') : t('historyShow')}</Text>
        </Pressable>
      )}
      {isOpen && !!error && <Text style={[styles.body, { color: colors.secondaryText }]}>{error}</Text>}
      {isOpen && !error && !days && <Text style={[styles.body, { color: colors.secondaryText }]}>…</Text>}
      {isOpen && days && days.length === 0 && <Text style={[styles.body, { color: colors.secondaryText }]}>{t('historyEmpty')}</Text>}
      {isOpen && days && days.length > 0 && (
        <>
          <View style={styles.segment}>
            {([['bars', t('historyViewBars')], ['line', t('historyViewLine')]] as const).map(([name, label]) => (
              <Pressable
                key={name}
                onPress={() => setView(name)}
                style={[styles.smallButton, { borderColor: view === name ? accent : colors.border, borderWidth: view === name ? 1.5 : 1 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: view === name }}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {hasAccounts && (
            <View style={styles.statLegend}>
              <View style={styles.statLegendItem}>
                <View style={[styles.statSwatch, { backgroundColor: view === 'line' ? colors.secondaryText : colors.border }]} />
                <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('historyWithout')}</Text>
              </View>
              <View style={styles.statLegendItem}>
                <View style={[styles.statSwatch, { backgroundColor: accent }]} />
                <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('historyWith')}</Text>
              </View>
              {view === 'bars' && <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('historyFormat')}</Text>}
            </View>
          )}
          {view === 'line' ? (
            <>
              <View style={styles.segment}>
                {([[30, t('historyRange30')], [90, t('historyRange90')], ['all', t('historyRangeAll')]] as const).map(([value, label]) => (
                  <Pressable
                    key={String(value)}
                    onPress={() => setRange(value)}
                    style={[styles.smallButton, { borderColor: range === value ? accent : colors.border, borderWidth: range === value ? 1.5 : 1 }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: range === value }}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <StudioHistoryChart series={fillDailySeries(days, range)} accent={accent} />
            </>
          ) : (
            <>
              <Text style={[styles.linkText, { color: colors.text }]}>{t('historyMonths')}</Text>
              {months.map(([key, month]) => barRow(key, monthLabel(key), month.opens, month.accounts, monthMax, true))}
              <Text style={[styles.linkText, { color: colors.text }]}>{t('historyDays')}</Text>
              {shownDays.map((day) => barRow(day.day, dayLabel(day.day), day.opens, day.accounts ?? 0, dayMax))}
              {shown < days.length && (
                <Pressable
                  onPress={() => setShown((count) => count + HISTORY_PAGE)}
                  style={[styles.smallButton, { borderColor: colors.border, alignSelf: 'flex-start' }]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{t('historyMore')}</Text>
                </Pressable>
              )}
            </>
          )}
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('historyNote')}</Text>
        </>
      )}
    </View>
  );
}

// ---- Grammar -------------------------------------------------------------------------------

// A topic is on, partly on (some of its lessons are off) or off. Opening a topic with the arrow
// lets the teacher switch single lessons off; an off topic hides all of its lessons.
export function GrammarTopics({ draft, onChange, accent }: { draft: Draft; onChange: OnChange; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  // The grammar a teacher can switch on or off: Ellie's lessons, without the ones kept for the original Ellie.
  const kept = useKeptForOwner();
  const topicCategories = useMemo(() => filterGrammarCategories(grammarCategories, [], [...kept.grammar]), [kept.grammar]);
  const hiddenLessons = useMemo(() => new Set(draft.hiddenGrammarLessons), [draft.hiddenGrammarLessons]);
  // Topics that already have lessons switched off start open, so nothing is hidden from the teacher.
  const [open, setOpen] = useState<Set<string>>(
    () =>
      new Set(
        topicCategories.flatMap((level) =>
          level.subcategories
            .filter((sub) => sub.lessons.some((lesson: any) => draft.hiddenGrammarLessons.includes(String(lesson.id))))
            .map((sub) => sub.title)
        )
      )
  );

  const toggleOpen = (title: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  // off -> on; on -> off; partly on -> every lesson of the topic back on.
  const cycleTopic = (sub: { title: string; lessons: any[] }, state: 'on' | 'some' | 'off') => {
    if (state === 'off') {
      onChange({ hiddenGrammarTopics: draft.hiddenGrammarTopics.filter((title) => title !== sub.title) });
    } else if (state === 'some') {
      const ids = new Set(sub.lessons.map((lesson: any) => String(lesson.id)));
      onChange({ hiddenGrammarLessons: draft.hiddenGrammarLessons.filter((id) => !ids.has(id)) });
    } else {
      onChange({ hiddenGrammarTopics: [...draft.hiddenGrammarTopics, sub.title] });
    }
  };

  const offTopics = draft.hiddenGrammarTopics.length;
  const offLessons = draft.hiddenGrammarLessons.length;

  return (
    <View style={g.page}>
      <PageHeader title={t('grammarTitle')} description={t('grammarIntro')} />

      <Card style={g.summary}>
        {offTopics + offLessons === 0 ? (
          <View style={g.summaryText}>
            <MaterialIcons name="check-circle" size={22} color={colors.success} />
            <Text style={[g.summaryLabel, { color: colors.text }]}>{t('grammarAllOn')}</Text>
          </View>
        ) : (
          <>
            <View style={g.summaryText}>
              {offTopics > 0 && <Pill text={t('grammarOffTopics', { count: offTopics })} tone="warning" />}
              {offLessons > 0 && <Pill text={t('grammarOffLessons', { count: offLessons })} tone="warning" />}
            </View>
            <Button label={t('grammarSwitchAllOn')} variant="outline" small onPress={() => onChange({ hiddenGrammarTopics: [], hiddenGrammarLessons: [] })} />
          </>
        )}
      </Card>

      {topicCategories.map((level) => (
        <View key={level.group} style={g.level}>
          <SectionTitle title={level.title} />
          <Card style={g.categoryCard}>
            {level.subcategories.map((sub, index) => {
              const topicOn = !draft.hiddenGrammarTopics.includes(sub.title);
              const total = sub.lessons.length;
              const hiddenCount = sub.lessons.filter((lesson: any) => hiddenLessons.has(String(lesson.id))).length;
              const state: 'on' | 'some' | 'off' = !topicOn ? 'off' : hiddenCount === 0 ? 'on' : 'some';
              const isOpen = open.has(sub.title);
              return (
                <View key={sub.title} style={[index > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }, state === 'off' && { backgroundColor: colors.surface }]}>
                  <View style={g.topicHeader}>
                    <Pressable
                      onPress={() => cycleTopic(sub, state)}
                      style={g.topicCheck}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: state === 'on' ? true : state === 'some' ? 'mixed' : false }}
                      accessibilityLabel={sub.title}
                    >
                      <MaterialIcons
                        name={state === 'on' ? 'check-box' : state === 'some' ? 'indeterminate-check-box' : 'check-box-outline-blank'}
                        size={26}
                        color={state === 'off' ? colors.secondaryText : accent}
                      />
                    </Pressable>
                    <Pressable onPress={() => toggleOpen(sub.title)} style={g.topicTitleButton} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
                      <View style={g.topicText}>
                        <Text style={[g.topicTitle, { color: state === 'off' ? colors.secondaryText : colors.text }]}>{sub.title}</Text>
                        {state === 'off' ? (
                          <Pill text={t('topicOff')} />
                        ) : (
                          <Text style={[g.topicCount, { color: state === 'some' ? colors.warnText : colors.muted }]}>{t('topicLessonsOn', { count: total - hiddenCount, total })}</Text>
                        )}
                      </View>
                      <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={24} color={colors.secondaryText} />
                    </Pressable>
                  </View>
                  {isOpen && (
                    <View style={[g.topicLessons, { backgroundColor: colors.surface }]}>
                      {sub.lessons.map((lesson: any) => {
                        const id = String(lesson.id);
                        const lessonOn = !hiddenLessons.has(id);
                        return (
                          <Pressable
                            key={id}
                            onPress={() => onChange({ hiddenGrammarLessons: toggleLibraryId(draft.hiddenGrammarLessons, id) })}
                            disabled={state === 'off'}
                            style={[g.topicLessonRow, state === 'off' && styles.disabled]}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: lessonOn && state !== 'off', disabled: state === 'off' }}
                            accessibilityLabel={String(lesson.title)}
                          >
                            <MaterialIcons name={lessonOn ? 'check-box' : 'check-box-outline-blank'} size={22} color={lessonOn ? accent : colors.secondaryText} />
                            <Text style={[g.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </View>
  );
}

const g = StyleSheet.create({
  page: { gap: 20 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  empty: { fontSize: 15, lineHeight: 22 },
  categoryCard: { padding: 0, gap: 0, overflow: 'hidden' },
  categoryHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8, paddingLeft: 8, paddingRight: 12 },
  categoryTitleButton: { flex: 1, flexBasis: 220, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  categoryTitle: { flexShrink: 1, fontSize: 18, fontWeight: '800' },

  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14 },
  summaryText: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, flexShrink: 1 },
  summaryLabel: { fontSize: 15, fontWeight: '700' },
  level: { gap: 12 },
  topicHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  topicCheck: { width: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  topicTitleButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingRight: 14 },
  topicText: { flex: 1, minWidth: 0, gap: 3 },
  topicTitle: { fontSize: 16, fontWeight: '800' },
  topicCount: { fontSize: 13, fontWeight: '600' },
  topicLessons: { paddingLeft: 56, paddingRight: 14, paddingVertical: 6 },
  topicLessonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  lessonTitle: { flex: 1, fontSize: 14, fontWeight: '600' },
});
