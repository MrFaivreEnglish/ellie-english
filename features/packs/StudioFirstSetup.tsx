import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { teacherLibraryCategories } from './packLibrary';
import type { PackDraft } from './teacherPackLogic';
import { useKeptForOwner } from './studioOwnerOnly';
import { PhonePreview } from './StudioParts';
import { LibraryList } from './StudioSections';
import { useStudioText, type StudioKey } from './studioText';
import { styles } from './studioStyles';
import { Button, Card, FieldLabel, HelpText, PageHeader, Pill, SectionTitle } from './StudioUI';

// What a teacher sees the first time they open Studio, before their Ellie exists: two short steps (a name, some lessons
// to start with; the welcome message and the credit are set later on the Your Ellie page) next to a live preview of what their students will see. Nothing is published here.

export type FirstSetupValues = Pick<PackDraft, 'name' | 'welcome' | 'showCredit' | 'creditName' | 'libraryIds'>;

const WIDE_BREAKPOINT = 900;
const STEPS: StudioKey[] = ['firstStepName', 'firstStepLessons'];

function Stepper({ step, onGo }: { step: number; onGo: (step: number) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('firstStepOf', { step: step + 1, total: STEPS.length })} accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }} style={s.stepper}>
      {STEPS.map((key, index) => {
        const done = index < step;
        const current = index === step;
        const badge = (
          <>
            <View style={[s.badge, { backgroundColor: done ? colors.success : current ? colors.primary : colors.divider }]}>
              {done ? (
                <MaterialIcons name="check" size={16} color="#FFFFFF" />
              ) : (
                <Text style={[s.badgeText, { color: current ? '#FFFFFF' : colors.secondaryText }]}>{index + 1}</Text>
              )}
            </View>
            <Text style={[s.stepLabel, { color: current ? colors.text : colors.secondaryText, fontWeight: current ? '800' : '600' }]}>{t(key)}</Text>
          </>
        );
        return (
          <View key={key} style={s.stepItem}>
            {index > 0 && <View style={[s.stepLine, { backgroundColor: done || current ? colors.primary : colors.divider }]} />}
            {done ? (
              <Pressable onPress={() => onGo(index)} accessibilityRole="button" accessibilityLabel={t(key)} style={s.stepButton}>
                {badge}
              </Pressable>
            ) : (
              <View style={s.stepButton} accessibilityState={{ selected: current }}>
                {badge}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function FirstSetup({ busy, banner, onCreate }: { busy: boolean; banner?: ReactNode; onCreate: (values: FirstSetupValues) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const { width } = useWindowDimensions();
  const kept = useKeptForOwner();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<FirstSetupValues>({ name: '', welcome: '', showCredit: true, creditName: '', libraryIds: [] });
  const patch = (next: Partial<FirstSetupValues>) => setValues((current) => ({ ...current, ...next }));

  const categories = useMemo(() => teacherLibraryCategories(vocabularyCategories, kept.vocabulary), [kept.vocabulary]);
  const total = useMemo(() => categories.reduce((sum, category) => sum + category.lessons.length, 0), [categories]);
  const named = values.name.trim().length > 0;
  const field = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }];
  const showPreview = width >= WIDE_BREAKPOINT;
  const previewDraft: PackDraft = { ...values, lessons: [], chapters: [], hiddenGrammarTopics: [], hiddenGrammarLessons: [] };

  const nameStep = (
    <>
      <SectionTitle title={t('firstNameTitle')} />
      <View style={s.field}>
        <FieldLabel text={t('yourName')} required />
        <TextInput
          value={values.name}
          onChangeText={(name) => patch({ name })}
          maxLength={60}
          autoFocus
          placeholder={t('namePlaceholder')}
          placeholderTextColor={colors.muted}
          onSubmitEditing={() => named && setStep(1)}
          style={[...field, styles.nameInput]}
          accessibilityLabel={t('yourName')}
        />
        <HelpText text={t('firstNameHelp')} />
      </View>
    </>
  );

  // The lessons are not inside a card: every group is its own card already, as in the Lesson library.
  const lessonsStep = (
    <>
      <SectionTitle title={t('firstLessonsTitle')} right={<Pill text={t('libChosenSummary', { done: values.libraryIds.length, total })} tone={values.libraryIds.length ? 'primary' : 'neutral'} />} />
      <HelpText text={t('firstLessonsHelp')} />
      <LibraryList draft={previewDraft} onChange={(next) => next.libraryIds && patch({ libraryIds: next.libraryIds })} accent={colors.primary} openFirst />
    </>
  );

  const last = step === STEPS.length - 1;
  return (
    <View style={[s.page, showPreview && s.pageWide]}>
      <View style={s.main}>
        <PageHeader title={t('setupTitle')} description={t('setupIntro')} />
        <Stepper step={step} onGo={setStep} />
        {banner}
        {step === 0 ? <Card>{nameStep}</Card> : lessonsStep}
        <View style={[s.actions, last && s.actionsSticky, last && { backgroundColor: colors.background, borderTopColor: colors.border }]}>
          {step > 0 ? <Button label={t('firstBack')} variant="ghost" onPress={() => setStep(step - 1)} disabled={busy} /> : <View />}
          {last ? (
            <Button label={t('createMyEllie')} icon="check" onPress={() => onCreate({ ...values, name: values.name.trim() })} disabled={busy || !named} />
          ) : (
            <Button label={t('firstNext')} icon="arrow-forward" onPress={() => setStep(step + 1)} disabled={!named} />
          )}
        </View>
        {last && <HelpText text={t('firstAfter')} />}
      </View>
      {showPreview && (
        <View style={s.side}>
          <PhonePreview draft={previewDraft} accent={colors.primary} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 24, gap: 20 },
  pageWide: { maxWidth: 1100, flexDirection: 'row', alignItems: 'flex-start', gap: 32 },
  main: { flex: 1, minWidth: 0, gap: 20 },
  side: { width: 320 },

  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepItem: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  stepLine: { width: 28, height: 3, borderRadius: 2, marginHorizontal: 6 },
  stepButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 14, fontWeight: '800' },
  stepLabel: { fontSize: 14 },

  field: { gap: 6 },

  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // On a long list the buttons stay in view at the bottom of the screen (web).
  actionsSticky: { paddingVertical: 12, borderTopWidth: 1, ...(Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0, zIndex: 5 } as object) : {}) },
});
