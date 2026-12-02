import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { fetchAdminLeaderboard, renameStudent, resetStudentXp, type AdminStudentRow } from './teacherPackApi';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { useStudioText } from './studioText';
import { Banner } from './StudioParts';
import { Button, Card, PageHeader, Pill, Segmented } from './StudioUI';
import { NameFilterCard } from './StudioNameFilter';
import { styles as studio } from './studioStyles';
import { getXPLevel } from '../progress/xpLevels';

type Scope = 'week' | 'year' | 'all';

// The owner's view of the leaderboard: every student with an account (the students' own board shows only the top 20, and
// leaves out those who hid themselves or have no XP yet), for this week or the school year.
export function LeaderboardPage() {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [scope, setScope] = useState<Scope>('week');
  const [students, setStudents] = useState<AdminStudentRow[] | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async (next: Scope) => {
    setIsLoading(true);
    setError('');
    try {
      setStudents(await fetchAdminLeaderboard(next));
    } catch (caught) {
      setStudents(null);
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load(scope);
  }, [load, scope]);

  const hiddenCount = students?.filter((student) => student.hidden).length ?? 0;
  const blockedCount = students?.filter((student) => student.blockedName).length ?? 0;

  const resetXp = (student: AdminStudentRow) =>
    confirmDestructive(t('lbResetXp'), t('lbConfirmResetXp', { name: student.name, xp: student.totalXp ?? student.xp }), async () => {
      setIsSaving(true);
      setError('');
      try {
        await resetStudentXp(student.id);
        await load(scope);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : t('somethingWrong'));
      } finally {
        setIsSaving(false);
      }
    });

  const saveRename = async () => {
    if (!renaming) return;
    setIsSaving(true);
    setError('');
    try {
      const name = await renameStudent(renaming.id, renaming.name);
      setStudents((current) => current?.map((student) => (student.id === renaming.id ? { ...student, name, blockedName: false } : student)) ?? null);
      setRenaming(null);
      void load(scope);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={s.page}>
      <PageHeader title={t('lbTitle')} description={t('lbSubtitle')} />

      <View style={s.controls}>
        <Segmented<Scope>
          label={t('lbTitle')}
          value={scope}
          onChange={setScope}
          options={[
            { id: 'week', label: t('lbWeek') },
            { id: 'year', label: t('lbYear') },
            { id: 'all', label: t('lbAll') },
          ]}
        />
        <Pressable
          onPress={() => void load(scope)}
          disabled={isLoading}
          style={[s.refresh, { borderColor: colors.border }, isLoading && s.disabled]}
          accessibilityRole="button"
          accessibilityLabel={t('lbRefresh')}
        >
          <Text style={[s.refreshText, { color: colors.text }]}>{t('lbRefresh')}</Text>
        </Pressable>
      </View>

      {!!error && <Banner kind="error" text={error} onClose={() => setError('')} />}
      {isLoading && !students && !error && <ActivityIndicator color={colors.primary} />}

      {students && (
        <Card>
          {students.length === 0 ? (
            <Text style={[s.empty, { color: colors.secondaryText }]}>{t('lbEmpty')}</Text>
          ) : (
            <>
              <View style={s.countRow}>
                <Text style={[s.countText, { color: colors.secondaryText }]}>
                  {t('lbCount', { count: students.length })}
                  {hiddenCount ? ` · ${t('lbHiddenCount', { count: hiddenCount })}` : ''}
                  {blockedCount ? ` · ${t('lbBlockedCount', { count: blockedCount })}` : ''}
                </Text>
              </View>
              {students.map((student, index) => (
                <View key={`${student.place}-${student.username}`} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }}>
                <View
                  style={s.row}
                  accessible
                  accessibilityLabel={`${student.place}. ${student.name}, ${student.totalXp != null ? `Level ${getXPLevel(student.totalXp)}, ` : ''}${student.xp} XP${student.hidden ? `, ${t('lbHidden')}` : ''}${student.blockedName ? `, ${t('lbBlockedName')}` : ''}`}
                >
                  <View style={s.rowLeft}>
                    <Pill text={String(student.place)} tone={student.xp > 0 && student.place <= 3 ? 'primary' : 'neutral'} />
                    <View style={s.names}>
                      <Text style={[s.name, { color: student.xp > 0 ? colors.text : colors.secondaryText }]} numberOfLines={1}>
                        {student.name}
                      </Text>
                      {!!student.username && student.username !== student.name.toLowerCase() && (
                        <Text style={[s.username, { color: colors.secondaryText }]} numberOfLines={1}>@{student.username}</Text>
                      )}
                    </View>
                    {student.totalXp != null && <Pill text={`Lv ${getXPLevel(student.totalXp)}`} />}
                    {student.hidden && <Pill text={t('lbHidden')} tone="warning" />}
                    {student.blockedName && <Pill text={t('lbBlockedName')} tone="warning" />}
                  </View>
                  <Text style={[s.xp, { color: student.xp > 0 ? colors.text : colors.secondaryText }]}>{student.xp} XP</Text>
                </View>
                {renaming?.id === student.id ? (
                  <View style={s.renameRow}>
                    <TextInput
                      value={renaming.name}
                      onChangeText={(name) => setRenaming({ id: student.id, name })}
                      onSubmitEditing={() => void saveRename()}
                      maxLength={40}
                      autoFocus
                      autoCorrect={false}
                      editable={!isSaving}
                      accessibilityLabel={t('lbRenameLabel', { name: student.name })}
                      style={[studio.input, s.renameInput, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
                    />
                    <Button label={t('save')} onPress={() => void saveRename()} small disabled={isSaving || !renaming.name.trim()} />
                    <Button label={t('cancel')} onPress={() => setRenaming(null)} variant="ghost" small disabled={isSaving} />
                  </View>
                ) : (
                  !!student.id && (
                    <View style={s.actions}>
                      <Pressable
                        onPress={() => setRenaming({ id: student.id, name: student.name })}
                        accessibilityRole="button"
                        accessibilityLabel={t('lbRenameLabel', { name: student.name })}
                        style={s.renameLink}
                      >
                        <Text style={[s.renameText, { color: colors.link }]}>{t('lbRename')}</Text>
                      </Pressable>
                      {(student.totalXp ?? student.xp) > 0 && (
                        <Pressable
                          onPress={() => resetXp(student)}
                          disabled={isSaving}
                          accessibilityRole="button"
                          accessibilityLabel={t('lbResetXpLabel', { name: student.name })}
                          style={s.renameLink}
                        >
                          <Text style={[s.renameText, { color: colors.secondaryText }]}>{t('lbResetXp')}</Text>
                        </Pressable>
                      )}
                    </View>
                  )
                )}
                </View>
              ))}
            </>
          )}
          <Text style={[s.note, { color: colors.secondaryText }]}>{t('lbNote')}</Text>
        </Card>
      )}

      <NameFilterCard onChanged={() => void load(scope)} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 14 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  refresh: { minHeight: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  refreshText: { fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  empty: { fontSize: 15, lineHeight: 21 },
  countRow: { marginBottom: 6 },
  countText: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingVertical: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  names: { flexShrink: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '700' },
  username: { fontSize: 12, fontWeight: '600' },
  xp: { fontSize: 15, fontWeight: '800' },
  note: { fontSize: 13, lineHeight: 18, marginTop: 14 },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingBottom: 10 },
  renameInput: { flexGrow: 1, flexBasis: 200 },
  actions: { flexDirection: 'row', gap: 18, marginTop: -8 },
  renameLink: { minHeight: 44, justifyContent: 'center' },
  renameText: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
