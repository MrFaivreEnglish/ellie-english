import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { fetchAdminLeaderboard, renameStudent, resetStudentXp, setStudentBanned, type AdminStudentRow } from './teacherPackApi';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { useStudioText } from './studioText';
import { Banner } from './StudioParts';
import { Button, Card, PageHeader, Pill, SearchField, Segmented } from './StudioUI';
import { NameFilterCard } from './StudioNameFilter';
import { ResetPasswordCard } from './StudioResetPassword';
import { styles as studio } from './studioStyles';
import { getXPLevel } from '../progress/xpLevels';

type Show = 'all' | 'banned';

const foldForSearch = (value: string) => value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// The owner's list of every student with an account, to look after their names: rename a student, reset their XP,
// set a new password, ban them, and add words to the name filter. Banned students (by the owner, or because their
// saved name is blocked) come first.
export function StudentsPage() {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [students, setStudents] = useState<AdminStudentRow[] | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setStudents(await fetchAdminLeaderboard('all'));
    } catch (caught) {
      setStudents(null);
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const isBanned = (student: AdminStudentRow) => student.banned || student.blockedName;
  const bannedCount = students?.filter(isBanned).length ?? 0;

  const shown = useMemo(() => {
    const needle = foldForSearch(query.trim());
    return (students ?? [])
      .filter((student) => show === 'all' || isBanned(student))
      .filter((student) => !needle || foldForSearch(`${student.name} ${student.username}`).includes(needle))
      .sort((a, b) => Number(isBanned(b)) - Number(isBanned(a)) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }, [query, show, students]);

  const resetXp = (student: AdminStudentRow) =>
    confirmDestructive(t('lbResetXp'), t('lbConfirmResetXp', { name: student.name, xp: student.totalXp ?? student.xp }), async () => {
      setIsSaving(true);
      setError('');
      try {
        await resetStudentXp(student.id);
        await load();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : t('somethingWrong'));
      } finally {
        setIsSaving(false);
      }
    });

  const changeBan = (student: AdminStudentRow, banned: boolean) => {
    const run = async () => {
      setIsSaving(true);
      setError('');
      try {
        await setStudentBanned(student.id, banned);
        setStudents((current) => current?.map((item) => (item.id === student.id ? { ...item, banned } : item)) ?? null);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : t('somethingWrong'));
      } finally {
        setIsSaving(false);
      }
    };
    if (banned) confirmDestructive(t('stBan'), t('stConfirmBan', { name: student.name }), run);
    else void run();
  };

  const saveRename = async () => {
    if (!renaming) return;
    setIsSaving(true);
    setError('');
    try {
      const name = await renameStudent(renaming.id, renaming.name);
      setStudents((current) => current?.map((student) => (student.id === renaming.id ? { ...student, name } : student)) ?? null);
      setRenaming(null);
      void load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={s.page}>
      <PageHeader title={t('stTitle')} description={t('stSubtitle')} />

      <View style={s.controls}>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('stSearch')} label={t('stSearch')} clearLabel={t('stSearchClear')} />
        <Segmented<Show>
          label={t('stTitle')}
          value={show}
          onChange={setShow}
          options={[
            { id: 'all', label: t('stShowAll') },
            { id: 'banned', label: t('stShowBanned', { count: bannedCount }) },
          ]}
        />
      </View>

      {!!error && <Banner kind="error" text={error} onClose={() => setError('')} />}
      {isLoading && !students && !error && <ActivityIndicator color={colors.primary} />}

      {students && (
        <Card>
          {students.length === 0 ? (
            <Text style={[s.empty, { color: colors.secondaryText }]}>{t('lbEmpty')}</Text>
          ) : shown.length === 0 ? (
            <Text style={[s.empty, { color: colors.secondaryText }]}>{show === 'banned' && !query.trim() ? t('stNoBanned') : t('stNoMatch')}</Text>
          ) : (
            <>
              <Text style={[s.countText, { color: colors.secondaryText }]}>{t('lbCount', { count: shown.length })}</Text>
              {shown.map((student, index) => (
                <View key={student.id || student.username} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }}>
                  <View
                    style={s.row}
                    accessible
                    accessibilityLabel={`${student.name}${student.username ? `, @${student.username}` : ''}, ${student.totalXp != null ? `Level ${getXPLevel(student.totalXp)}, ` : ''}${student.totalXp ?? student.xp} XP${student.banned ? `, ${t('stBannedPill')}` : ''}${student.blockedName ? `, ${t('lbBlockedName')}` : ''}`}
                  >
                    <View style={s.names}>
                      <Text style={[s.name, { color: colors.text }]} numberOfLines={1}>{student.name}</Text>
                      {!!student.username && student.username !== student.name.toLowerCase() && (
                        <Text style={[s.username, { color: colors.secondaryText }]} numberOfLines={1}>@{student.username}</Text>
                      )}
                    </View>
                    {student.banned && <Pill text={t('stBannedPill')} tone="warning" />}
                    {student.blockedName && <Pill text={t('lbBlockedName')} tone="warning" />}
                    {student.totalXp != null && <Pill text={`Lv ${getXPLevel(student.totalXp)}`} />}
                    <Text style={[s.xp, { color: colors.secondaryText }]}>{student.totalXp ?? student.xp} XP</Text>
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
                          style={s.link}
                        >
                          <Text style={[s.linkText, { color: colors.link }]}>{t('lbRename')}</Text>
                        </Pressable>
                        {(student.totalXp ?? student.xp) > 0 && (
                          <Pressable
                            onPress={() => resetXp(student)}
                            disabled={isSaving}
                            accessibilityRole="button"
                            accessibilityLabel={t('lbResetXpLabel', { name: student.name })}
                            style={s.link}
                          >
                            <Text style={[s.linkText, { color: colors.secondaryText }]}>{t('lbResetXp')}</Text>
                          </Pressable>
                        )}
                        <Pressable
                          onPress={() => changeBan(student, !student.banned)}
                          disabled={isSaving}
                          accessibilityRole="button"
                          accessibilityLabel={t(student.banned ? 'stUnbanLabel' : 'stBanLabel', { name: student.name })}
                          style={s.link}
                        >
                          <Text style={[s.linkText, { color: student.banned ? colors.link : colors.secondaryText }]}>{t(student.banned ? 'stUnban' : 'stBan')}</Text>
                        </Pressable>
                      </View>
                    )
                  )}
                </View>
              ))}
            </>
          )}
        </Card>
      )}

      <ResetPasswordCard />
      <NameFilterCard onChanged={() => void load()} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 14 },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  empty: { fontSize: 15, lineHeight: 21 },
  countText: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '700' },
  username: { fontSize: 12, fontWeight: '600' },
  xp: { fontSize: 14, fontWeight: '700' },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingBottom: 10 },
  renameInput: { flexGrow: 1, flexBasis: 200 },
  actions: { flexDirection: 'row', gap: 18, marginTop: -8 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
