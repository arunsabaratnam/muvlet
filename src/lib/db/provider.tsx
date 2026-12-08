import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { DbContext } from './context';
import { prepareDb } from './prepare';
import { serialized } from './serial';

function Share({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const shared = useMemo(() => serialized(db), [db]);
  return <DbContext value={shared}>{children}</DbContext>;
}

/** Shown when the database can't be opened, instead of a splash screen that never lifts. */
function DataError({ onRetry }: { onRetry: () => void }) {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Your food data didn&apos;t open
      </Text>
      <Text style={styles.body}>
        Your phone may be low on space. Free some up, then try again.
      </Text>
      <Button title="Try again" onPress={onRetry} />
    </View>
  );
}

/** Opens the app's database, brings it up to date, then shows `children`. */
export function DbProvider({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState(false);
  // A new key opens the database afresh on "Try again".
  const [attempt, setAttempt] = useState(0);

  if (failed) {
    return (
      <DataError
        onRetry={() => {
          setFailed(false);
          setAttempt(attempt + 1);
        }}
      />
    );
  }
  return (
    <SQLiteProvider
      key={attempt}
      databaseName="muvlet.db"
      onInit={prepareDb}
      // expo-sqlite reports the error while it renders, so show the error screen just after.
      onError={() => queueMicrotask(() => setFailed(true))}>
      <Share>{children}</Share>
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
