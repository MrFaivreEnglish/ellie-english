import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { deleteTeacher, fetchAdminTeachers, resetStudentPassword, setTeacherSuspended, type AdminTeacher } from './teacherPackApi';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import { Banner, SectionHeader, useStudioTones } from './StudioParts';
import { UsageStats } from './StudioSections';

// Set a new password for a student who forgot theirs.
function ResetPasswordCard() {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const canReset = username.trim().length >= 3 && password.length >= 6 && !isBusy;

  const reset = async () => {
    setIsBusy(true);
    setResult(null);
    try {
      const done = await resetStudentPassword(username, password);
      setResult({ kind: 'info', text: t('resetDone', { username: done }) });
      setPassword('');
    } catch (caught) {
      setResult({ kind: 'error', text: caught instanceof Error ? caught.message : t('somethingWrong') });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{t('resetTitle')}</Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>{t('resetHelp')}</Text>
      <TextInput
        value={username}
        onChangeText={setUsername}
        placeholder={t('resetUsername')}
        placeholderTextColor={colors.secondaryText}
        autoCapitalize="none"
        autoCorrect={false}
        style={[styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
        accessibilityLabel={t('resetUsername')}
      />
      {/* Shown as typed on purpose: the owner has to read it out to the student. */}
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={t('resetPassword')}
        placeholderTextColor={colors.secondaryText}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={72}
        style={[styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
        accessibilityLabel={t('resetPassword')}
      />
      <Pressable
        onPress={reset}
        disabled={!canReset}
        style={[styles.button, styles.buttonAuto, { backgroundColor: colors.primary }, !canReset && styles.disabled]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{t('resetButton')}</Text>
      </Pressable>
      {result && <Banner kind={result.kind} text={result.text} onClose={() => setResult(null)} />}
    </View>
  );
}

// Only the Ellie owner sees this page: who builds an Ellie, and the controls to pause or remove them.
export function AdminTeachers() {
  const { colors } = useTheme();
  const { t, language } = useStudioText();
  const tones = useStudioTones();
  const [teachers, setTeachers] = useState<AdminTeacher[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setTeachers(await fetchAdminTeachers());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (userId: string, action: () => Promise<void>) => {
    setBusyId(userId);
    setError('');
    try {
      await action();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setBusyId(null);
    }
  };

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(language);
  };

  return (
    <>
      <SectionHeader title={t('adminTitle')} subtitle={t('adminSubtitle')} />
      <ResetPasswordCard />
      {!!error && <Banner kind="error" text={error} onClose={() => setError('')} />}
      {teachers === null && !error && <ActivityIndicator color={colors.primary} />}
      {teachers?.length === 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('adminEmpty')}</Text>
        </View>
      )}
      {teachers?.map((teacher) => (
        <View key={teacher.userId} style={[styles.adminRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.groupHeader}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
              {teacher.username || teacher.userId.slice(0, 8)}
              {teacher.isYou ? ` (${t('adminYou')})` : ''}
            </Text>
            <View style={[styles.statusPill, { backgroundColor: teacher.suspended ? tones.errorBackground : tones.okBackground }]}>
              <Text style={[styles.statusPillText, { color: teacher.suspended ? tones.errorText : tones.okText }]}>
                {teacher.suspended ? t('adminSuspended') : t('adminActive')}
              </Text>
            </View>
          </View>
          {teacher.pack ? (
            <>
              <Text style={[styles.body, { color: colors.text }]}>
                {teacher.pack.name} · {teacher.pack.code}
              </Text>
              <Text style={[styles.body, { color: colors.secondaryText }]}>
                {teacher.pack.version > 1 ? t('adminLastPublished', { date: formatDate(teacher.pack.publishedAt) }) : t('adminNeverPublished')}
              </Text>
              <Text style={[styles.body, { color: colors.secondaryText }]}>
                {t('adminContent', { library: teacher.pack.libraryCount, own: teacher.pack.lessonCount, chapters: teacher.pack.chapterCount })}
              </Text>
              <UsageStats stats={teacher.stats} accent={colors.primary} title="" none={t('adminOpens', { count: 0 })} bare />
            </>
          ) : (
            <Text style={[styles.body, { color: colors.secondaryText }]}>{t('adminNeverPublished')}</Text>
          )}
          {!teacher.isYou && (
            <View style={styles.buttonRow}>
              <Pressable
                disabled={busyId === teacher.userId}
                onPress={() => {
                  const next = !teacher.suspended;
                  const proceed = () => run(teacher.userId, () => setTeacherSuspended(teacher.userId, next));
                  if (next) confirmDestructive(t('adminSuspend'), t('adminConfirmSuspend'), proceed);
                  else void proceed();
                }}
                style={[styles.smallButton, { borderColor: colors.border }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{teacher.suspended ? t('adminRestore') : t('adminSuspend')}</Text>
              </Pressable>
              <Pressable
                disabled={busyId === teacher.userId}
                onPress={() =>
                  confirmDestructive(t('adminDelete'), t('adminConfirmDelete'), () => run(teacher.userId, () => deleteTeacher(teacher.userId)))
                }
                style={[styles.smallButton, { borderColor: tones.error }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: tones.error }]}>{t('adminDelete')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </>
  );
}
