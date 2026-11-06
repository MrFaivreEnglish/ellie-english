import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { useStudioText } from './studioText';
import { summariseWeek, type WeekDay } from './historySeries';
import { OriginalHistory, type Section } from './StudioSections';
import { Button, Card, PageHeader, SectionTitle } from './StudioUI';
import type { DailyOpens } from './teacherPackApi';
import type { PackDraft } from './teacherPackLogic';
import { splitGrammar, splitVocabulary } from './promotedLogic';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';

// The Overview of the original Ellie: how often it was opened, where to start adding things, and how it all works.

const CHART_HEIGHT = 132;

// "Wed 21": the weekday and the day of the month, in the language Studio is in (English puts the weekday first).
const dayLabel = (iso: string, language: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(language === 'en' ? 'en-US' : language, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

function OpensChart({ days, hasSplit, max }: { days: WeekDay[]; hasSplit: boolean; max: number }) {
  const { colors } = useTheme();
  const { t, language } = useStudioText();
  const label = `${t('statsChartLabel')}: ${days.map((day) => `${dayLabel(day.day, language)} ${day.total}${hasSplit ? ` (${day.signedIn})` : ''}`).join(', ')}`;

  return (
    <View accessibilityRole="image" accessibilityLabel={label} style={s.chart}>
      {days.map((day) => {
        const height = day.total === 0 ? 0 : Math.max(4, Math.round((day.total / max) * CHART_HEIGHT));
        const signedHeight = day.total === 0 || !hasSplit ? 0 : Math.round((day.signedIn / day.total) * height);
        const anonymousHeight = height - signedHeight;
        return (
          <View key={day.day} style={s.column}>
            <View>
              <Text style={[s.total, { color: colors.text }]}>{day.total}</Text>
              {hasSplit && <Text style={[s.signedInCount, { color: colors.signedIn }]}>({day.signedIn})</Text>}
            </View>
            <View style={[s.barArea, { height: CHART_HEIGHT }, day.isToday && { borderStyle: 'dashed', borderColor: colors.muted, borderWidth: 1.5, borderRadius: 8 }]}>
              {anonymousHeight > 0 && (
                <View style={[s.segment, { height: anonymousHeight, backgroundColor: hasSplit ? colors.anonymous : colors.signedIn }]} />
              )}
              {signedHeight > 0 && <View style={[s.segment, { height: signedHeight, backgroundColor: colors.signedIn, marginTop: anonymousHeight > 0 ? 2 : 0 }]} />}
            </View>
            <Text style={[s.dayLabel, { color: day.isToday ? colors.text : colors.muted, fontWeight: day.isToday ? '800' : '600' }]}>
              {dayLabel(day.day, language)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Swatch({ color, text }: { color: string; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={s.legendItem}>
      <View style={[s.swatch, { backgroundColor: color }]} />
      <Text style={[s.legendText, { color: colors.secondaryText }]}>{text}</Text>
    </View>
  );
}

// `none`: what to say when nothing was opened this week (a teacher's students have a different story than the original's).
export function UsageCard({ stats, none }: { stats: DailyOpens[]; none?: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const week = useMemo(() => summariseWeek(stats), [stats]);
  const max = Math.max(1, ...week.days.map((day) => day.total));

  return (
    <Card>
      <SectionTitle title={t('statsOverviewTitle')} />
      {week.total === 0 ? (
        <Text style={[s.none, { color: colors.secondaryText }]}>{none ?? t('statsOriginalNone')}</Text>
      ) : (
        <>
          <View style={s.totalRow}>
            <Text style={[s.bigNumber, { color: colors.text }]}>{week.total}</Text>
            {week.hasSplit && (
              <View style={s.legend}>
                <Swatch color={colors.signedIn} text={t('statsLegendSignedIn', { count: week.signedIn })} />
                <Swatch color={colors.anonymous} text={t('statsLegendAnonymous', { count: week.anonymous })} />
              </View>
            )}
          </View>
          <OpensChart days={week.days} hasSplit={week.hasSplit} max={max} />
        </>
      )}
      <View style={s.privacy}>
        <MaterialIcons name="lock-outline" size={16} color={colors.muted} />
        <Text style={[s.privacyText, { color: colors.muted }]}>{t('statsPrivacy')}</Text>
      </View>
    </Card>
  );
}

// One of the three ways in: add a word list, write a grammar lesson, build a chapter. With nothing yet it opens the
// empty editor; with something it opens the list.
function StartCard({
  icon,
  title,
  body,
  count,
  onPress,
}: {
  icon: string;
  title: string;
  body: string;
  count: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${title}. ${body} ${t('soFar', { count })}`}
      style={[s.startCard, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={[s.startIcon, { backgroundColor: colors.primarySoft }]}>
        <MaterialIcons name={icon as any} size={24} color={colors.link} />
      </View>
      <Text style={[s.startTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[s.startBody, { color: colors.secondaryText }]}>{body}</Text>
      <View style={s.startFoot}>
        <Text style={[s.startCount, { color: colors.muted }]}>{t('soFar', { count })}</Text>
        <View style={s.startGo}>
          <Text style={[s.startGoText, { color: colors.link }]}>{count > 0 ? t('seeThem') : t('startArrow')}</Text>
          <MaterialIcons name="arrow-forward" size={18} color={colors.link} />
        </View>
      </View>
    </Pressable>
  );
}

// "Connection history": one line saying what it is, and a button that opens the full list in a sheet.
function HistoryRow({ accent }: { accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card style={s.historyCard}>
        <View style={s.historyText}>
          <Text style={[s.historyTitle, { color: colors.text }]}>{t('historyTitle')}</Text>
          <Text style={[s.historyDescription, { color: colors.muted }]}>{t('historyDescription')}</Text>
        </View>
        <Button label={t('historyView')} variant="outline" small onPress={() => setOpen(true)} accessibilityLabel={`${t('historyView')}: ${t('historyTitle')}`} />
      </Card>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.sheetBackdrop} onPress={() => setOpen(false)} accessibilityLabel={t('close')}>
          <Pressable style={[s.sheet, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => {}}>
            <View style={[s.sheetHead, { borderBottomColor: colors.divider }]}>
              <Text accessibilityRole="header" {...({ 'aria-level': 2 } as object)} style={[s.historyTitle, { color: colors.text }]}>{t('historyTitle')}</Text>
              <Button label={t('close')} variant="ghost" small onPress={() => setOpen(false)} />
            </View>
            <ScrollView contentContainerStyle={s.sheetBody}>
              <OriginalHistory accent={accent} embedded />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function OverviewPage({
  draft,
  stats,
  accent,
  onGo,
  onStart,
}: {
  draft: PackDraft;
  stats: DailyOpens[];
  accent: string;
  // Open a page's list, or its empty editor.
  onGo: (section: Section) => void;
  onStart: (section: Section) => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  // What the owner still has of their own: lessons now part of the app are Ellie's, and no longer counted here.
  const lessonCount = splitVocabulary(draft.lessons, promotedVocabularyLessons).yours.length;
  const grammarCount = splitGrammar(draft.grammarLessons ?? [], promotedGrammarLessons).yours.length;
  const hows = [t('originalHow1'), t('originalHow2'), t('originalHow3')];
  const open = (section: Section, count: number) => (count > 0 ? onGo(section) : onStart(section));

  return (
    <View style={s.page}>
      <PageHeader title={t('navOriginal')} description={t('originalSubtitle')} />

      <View style={s.columns}>
        <View style={s.main}>
          <UsageCard stats={stats} />

          <View style={s.section}>
            <SectionTitle title={t('makeYoursTitle')} />
            <View style={s.starts}>
              <StartCard icon="style" title={t('makeVocabTitle')} body={t('makeVocabBody')} count={lessonCount} onPress={() => open('mine', lessonCount)} />
              <StartCard icon="spellcheck" title={t('makeGrammarTitle')} body={t('makeGrammarBody')} count={grammarCount} onPress={() => open('ownerGrammar', grammarCount)} />
              <StartCard icon="bookmarks" title={t('makeChapterTitle')} body={t('makeChapterBody')} count={draft.chapters.length} onPress={() => open('chapters', draft.chapters.length)} />
            </View>
          </View>
        </View>

        <View style={s.side}>
          <Card>
            <SectionTitle title={t('originalHowTitle')} />
            {hows.map((text, index) => (
              <View key={text} style={s.how}>
                <View style={[s.howBadge, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[s.howNumber, { color: colors.link }]}>{index + 1}</Text>
                </View>
                <Text style={[s.howText, { color: colors.secondaryText }]}>{text}</Text>
              </View>
            ))}
          </Card>
          <HistoryRow accent={accent} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 24 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' },
  main: { flexGrow: 2, flexShrink: 1, flexBasis: 520, minWidth: 0, gap: 24 },
  side: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 16 },
  section: { gap: 14 },
  none: { fontSize: 15, lineHeight: 22 },
  totalRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 },
  bigNumber: { fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  legend: { gap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 14, height: 14, borderRadius: 4 },
  legendText: { fontSize: 14, fontWeight: '700' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  column: { flex: 1, minWidth: 0, alignItems: 'stretch', gap: 4 },
  total: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  signedInCount: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
  barArea: { justifyContent: 'flex-end', alignItems: 'stretch', overflow: 'hidden' },
  segment: { width: '100%', borderRadius: 4 },
  dayLabel: { fontSize: 12, textAlign: 'center', minHeight: 30 },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  privacyText: { flex: 1, fontSize: 13, lineHeight: 18 },

  starts: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  startCard: { flexGrow: 1, flexShrink: 1, flexBasis: 190, minWidth: 0, borderWidth: 1, borderRadius: 16, padding: 18, gap: 8 },
  startIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  startTitle: { fontSize: 16, fontWeight: '800' },
  startBody: { fontSize: 14, lineHeight: 20 },
  startFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 4 },
  startCount: { fontSize: 13, fontWeight: '600' },
  startGo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  startGoText: { fontSize: 14, fontWeight: '800' },

  how: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  howBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  howNumber: { fontSize: 14, fontWeight: '800' },
  howText: { flex: 1, fontSize: 14, lineHeight: 21 },

  historyCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 16 },
  historyText: { flex: 1, flexBasis: 160, gap: 2 },
  historyTitle: { fontSize: 16, fontWeight: '800' },
  historyDescription: { fontSize: 13, lineHeight: 18 },
  sheetBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { width: '100%', maxWidth: 720, maxHeight: '90%', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1 },
  sheetBody: { padding: 20 },
});
