import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { useAccount } from '../account/AccountContext';
import { fetchTeacherSpace } from './teacherPackApi';

// Teachers manage classes on a computer, so the entry only exists on web, and only once the
// signed-in account is confirmed as a teacher. Everyone else never sees it.
export default function TeacherSpaceEntry() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const { session } = useAccount();
  const [isTeacher, setIsTeacher] = useState(false);
  const isSignedIn = !!session;

  useEffect(() => {
    if (Platform.OS !== 'web' || !isSignedIn) {
      setIsTeacher(false);
      return;
    }
    let active = true;
    fetchTeacherSpace()
      .then((space) => {
        if (active) setIsTeacher(space.isTeacher);
      })
      .catch(() => {
        if (active) setIsTeacher(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

  if (!isTeacher) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Pressable
        onPress={() => navigation.navigate('TeacherSpace')}
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel="Open teacher space"
      >
        <MaterialIcons name="school" size={24} color={colors.primary} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]}>Teacher space</Text>
          <Text style={[styles.body, { color: colors.secondaryText }]}>Your own version of Ellie: lessons, chapters, grammar.</Text>
        </View>
        <MaterialIcons name="chevron-right" size={24} color={colors.secondaryText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 8, borderRadius: 12, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 44 },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700' },
  body: { fontSize: 13, lineHeight: 18, marginTop: 2 },
});
