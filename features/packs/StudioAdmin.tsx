import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { deleteTeacher, fetchAdminTeachers, setTeacherSuspended, type AdminTeacher } from './teacherPackApi';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import { Banner, SectionHeader, useStudioTones } from './StudioParts';
import { UsageStats } from './StudioSections';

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
