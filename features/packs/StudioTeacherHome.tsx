import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { studentAppUrl } from '../../lib/config';
import type { TeacherPack, DailyOpens } from './teacherPackApi';
import { makeTeacherLink, type PackDraft } from './teacherPackLogic';
import { buildPrintSheetHtml, makeQrDataUrl, openPrintSheet } from './teacherShare';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import { UsageCard } from './StudioOverview';
import { Button, Card, FieldLabel, HelpText, PageHeader, Pill, SectionTitle, WarningBox, WarningLine } from './StudioUI';
import type { Section } from './StudioSections';

// A teacher's "Your Ellie" page: what is left to do, how to reach the students, how many came, and how the class looks to them.

type Step = { title: string; detail: string; done: boolean; go: Section | null };

function SetupCard({ steps, onGo }: { steps: Step[]; onGo: (section: Section) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const done = steps.filter((step) => step.done).length;
  const share = `${Math.round((done / steps.length) * 100)}%` as `${number}%`;

  return (
    <Card>
      <SectionTitle title={t('stepsTitle')} right={<Pill text={t('setupProgress', { done, total: steps.length })} tone="primary" />} />
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: steps.length, now: done }}
        style={[s.track, { backgroundColor: colors.divider }]}
      >
        <View style={[s.trackFill, { width: share, backgroundColor: colors.success }]} />
      </View>
      <View style={s.steps}>
        {steps.map((step, index) => {
          const row = (
            <>
              <View style={[s.stepBadge, { backgroundColor: step.done ? colors.success : colors.primarySoft }]}>
                {step.done ? (
                  <MaterialIcons name="check" size={18} color="#FFFFFF" />
                ) : (
                  <Text style={[s.stepNumber, { color: colors.link }]}>{index + 1}</Text>
                )}
              </View>
              <View style={s.stepText}>
                <Text style={[s.stepTitle, { color: colors.text }]}>{step.title}</Text>
                <Text style={[s.stepDetail, { color: colors.secondaryText }]}>{step.detail}</Text>
              </View>
              {step.go && <MaterialIcons name="chevron-right" size={22} color={colors.secondaryText} />}
            </>
          );
          const rowStyle = [s.step, { borderColor: colors.border, backgroundColor: step.done ? colors.surface : colors.card }];
          // The last step (publish) is done from the bar at the bottom, so it has nowhere to go.
          return step.go ? (
            <Pressable key={step.title} onPress={() => onGo(step.go as Section)} accessibilityRole="button" style={rowStyle}>
              {row}
            </Pressable>
          ) : (
            <View key={step.title} style={rowStyle}>
              {row}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function ShareCard({ pack, draft, published }: { pack: TeacherPack; draft: PackDraft; published: boolean }) {
  const { colors } = useTheme();
  const { t, language } = useStudioText();
  const link = makeTeacherLink(studentAppUrl, pack.code);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [qr, setQr] = useState('');

  useEffect(() => {
    let active = true;
    makeQrDataUrl(link)
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [link]);

  const copy = (what: 'code' | 'link') => {
    const clipboard = (globalThis as any).navigator?.clipboard;
    clipboard?.writeText?.(what === 'code' ? pack.code : link)?.then?.(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    });
  };

  const printSheet = () => {
    if (!qr) return;
    const name = draft.name.trim();
    openPrintSheet(
      buildPrintSheetHtml({
        name,
        link,
        code: pack.code,
        qr,
        lang: language,
        labels: {
          heading: t('printHeading'),
          subtitle: name ? t('printClassOf', { name }) : t('printOurClass'),
          scan: t('printScan'),
          codeIntro: t('printCode'),
          alt: t('qrAlt'),
          credit: t('printCredit'),
        },
      })
    );
  };

  const isWeb = Platform.OS === 'web';
  return (
    <Card>
      <SectionTitle title={t('shareTitle')} />
      {!published && (
        <WarningBox>
          <WarningLine text={t('shareNotPublished')} />
        </WarningBox>
      )}
      <View style={s.shareRow}>
        <View style={s.shareText}>
          <FieldLabel text={t('linkLabel')} />
          <View style={[s.linkBox, { borderColor: colors.inputBorder, backgroundColor: colors.surface }]}>
            <MaterialIcons name="link" size={20} color={colors.muted} />
            <Text selectable numberOfLines={1} style={[s.linkText, { color: colors.text }]}>{link}</Text>
          </View>
          <HelpText text={t('shareHelp')} />
          <View style={styles.buttonRow}>
            {isWeb && <Button label={copied === 'link' ? t('copied') : t('copyLink')} icon={copied === 'link' ? 'check' : 'content-copy'} onPress={() => copy('link')} />}
            <Button label={t('seeAsStudent')} icon="open-in-new" variant="outline" onPress={() => void Linking.openURL(link)} />
            {isWeb && <Button label={t('printSheet')} icon="print" variant="outline" disabled={!qr} onPress={printSheet} />}
          </View>
        </View>
        {!!qr && <Image source={{ uri: qr }} style={[s.qr, { borderColor: colors.border }]} accessibilityLabel={t('qrAlt')} />}
      </View>

      <View style={[styles.divider, { backgroundColor: colors.divider }]} />

      <View style={s.codeRow}>
        <View style={s.codeText}>
          <FieldLabel text={t('teacherCode')} />
          <HelpText text={t('codeHelp')} />
        </View>
        <View style={s.codeActions}>
          <View style={[s.codeBox, { backgroundColor: colors.primarySoft }]}>
            <Text selectable style={[s.code, { color: colors.link }]}>{pack.code}</Text>
          </View>
          {isWeb && <Button label={copied === 'code' ? t('copied') : t('copyCode')} icon={copied === 'code' ? 'check' : 'content-copy'} variant="outline" small onPress={() => copy('code')} />}
        </View>
      </View>
    </Card>
  );
}

function ClassCard({ draft, onChange }: { draft: PackDraft; onChange: (patch: Partial<PackDraft>) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const field = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }];

  return (
    <Card>
      <SectionTitle title={t('howSeen')} />
      <View style={s.field}>
        <FieldLabel text={t('yourName')} />
        <TextInput
          value={draft.name}
          onChangeText={(name) => onChange({ name })}
          maxLength={60}
          placeholder={t('namePlaceholder')}
          placeholderTextColor={colors.muted}
          style={[...field, styles.nameInput]}
          accessibilityLabel={t('yourName')}
        />
      </View>
      <View style={s.field}>
        <FieldLabel text={t('welcomeLabel')} />
        <TextInput
          value={draft.welcome}
          onChangeText={(welcome) => onChange({ welcome })}
          maxLength={300}
          multiline
          numberOfLines={3}
          placeholder={t('welcomePlaceholder')}
          placeholderTextColor={colors.muted}
          style={[...field, styles.shortMultiline]}
          accessibilityLabel={t('welcomeLabel')}
        />
        <HelpText text={t('welcomeHelp')} />
      </View>

      <View style={[styles.divider, { backgroundColor: colors.divider, marginVertical: 0 }]} />

      <Pressable
        onPress={() => onChange({ showCredit: !draft.showCredit })}
        style={s.creditRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: draft.showCredit }}
        accessibilityLabel={t('creditShow')}
      >
        <MaterialIcons name={draft.showCredit ? 'check-box' : 'check-box-outline-blank'} size={26} color={draft.showCredit ? colors.primary : colors.secondaryText} />
        <Text style={[s.creditText, { color: colors.text }]}>{t('creditShow')}</Text>
      </Pressable>
      {draft.showCredit && (
        <TextInput
          value={draft.creditName}
          onChangeText={(creditName) => onChange({ creditName })}
          maxLength={60}
          placeholder={draft.name.trim() || t('namePlaceholder')}
          placeholderTextColor={colors.muted}
          style={field}
          accessibilityLabel={t('creditNameLabel')}
        />
      )}
      <HelpText text={t('creditHelp')} />
    </Card>
  );
}

export function TeacherHome({
  pack,
  draft,
  isDirty,
  onChange,
  onGo,
  stats,
}: {
  pack: TeacherPack;
  draft: PackDraft;
  isDirty: boolean;
  onChange: (patch: Partial<PackDraft>) => void;
  onGo: (section: Section) => void;
  stats: DailyOpens[];
}) {
  const { t } = useStudioText();
  const hasContent = draft.chapters.length + draft.lessons.length > 0;
  const published = pack.version > 1 && !isDirty;
  const steps: Step[] = [
    {
      title: t('step1Title'),
      detail: draft.libraryIds.length ? t('step1Done', { count: draft.libraryIds.length }) : t('step1Todo'),
      done: draft.libraryIds.length > 0,
      go: 'library',
    },
    { title: t('step2Title'), detail: hasContent ? t('step2Done') : t('step2Todo'), done: hasContent, go: 'chapters' },
    { title: t('step3Title'), detail: published ? t('step3Done') : t('step3Todo'), done: published, go: null },
  ];

  return (
    <View style={s.page}>
      <PageHeader title={t('homeTitle')} description={t('homeSubtitle')} />
      {!steps.every((step) => step.done) && <SetupCard steps={steps} onGo={onGo} />}
      <ShareCard pack={pack} draft={draft} published={pack.version > 1} />
      <UsageCard stats={stats} none={t('statsNone')} />
      <ClassCard draft={draft} onChange={onChange} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 20 },

  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 4 },
  steps: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 56 },
  stepBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontSize: 15, fontWeight: '800' },
  stepText: { flex: 1, minWidth: 0, gap: 1 },
  stepTitle: { fontSize: 16, fontWeight: '800' },
  stepDetail: { fontSize: 14, lineHeight: 20 },

  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' },
  shareText: { flex: 1, flexBasis: 260, minWidth: 0, gap: 10 },
  linkBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, minHeight: 46 },
  linkText: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '700' },
  qr: { width: 160, height: 160, borderRadius: 12, borderWidth: 1 },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  codeText: { flex: 1, flexBasis: 220, minWidth: 0, gap: 4 },
  codeActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  codeBox: { borderRadius: 12, paddingHorizontal: 18, paddingVertical: 8 },
  code: { fontSize: 30, fontWeight: '800', letterSpacing: 4 },

  field: { gap: 6 },
  creditRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  creditText: { flex: 1, fontSize: 15, fontWeight: '700' },
});
