import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../features/settings/ThemeContext';
import { clearAccountSession, loadAccountSession, type AccountSession } from '../features/account/accountStorage';
import TeacherSpaceScreen from '../features/packs/TeacherSpaceScreen';
import { StudioTextProvider } from '../features/packs/studioText';
import StudioLogin from './StudioLogin';
import { installStudioWebStyles } from '../features/packs/studioWebStyles';

// Ellie Studio: a separate web app (same repo, same backend) where teachers build their own
// version of Ellie. Students never see it; they use the Ellie app with a teacher's code.
function StudioInner() {
  const { colors } = useTheme();
  const [session, setSession] = useState<AccountSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = 'Ellie Studio';
    installStudioWebStyles();
    let active = true;
    loadAccountSession()
      .then((existing) => {
        if (active) setSession(existing);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    await clearAccountSession();
    setSession(null);
  }, []);

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!session) return <StudioLogin onSignedIn={setSession} />;

  return <TeacherSpaceScreen username={session.user.username} onSignOut={signOut} />;
}

export default function StudioApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <StudioTextProvider>
          <StudioInner />
        </StudioTextProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
