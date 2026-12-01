import { router } from 'expo-router';
import { View } from 'react-native';

import { useMe } from '@/features/account/api';
import { Button, createStyles, ErrorState, LoadingState, Screen, Text } from '@/ui';

// Where a signed-in user lands. The template ships no feature of its own
// besides the account: replace this screen with the product's first one,
// or keep the greeting above it.

const useStyles = createStyles((theme) => ({
  intro: { gap: theme.spacing.sm },
}));

/** "Hello, Ada": the account's name, or a plain hello when it has none. */
function greeting(name: string): string {
  const trimmed = name.trim();
  return trimmed === '' ? 'Hello' : `Hello, ${trimmed}`;
}

export function HomeScreen() {
  const styles = useStyles();
  // The same query as Settings and the signed-in layout: one request for all three.
  const me = useMe();
  return (
    <Screen scroll edges={['left', 'right']} testID="home-screen">
      {me.isPending && <LoadingState label="Loading your account" />}
      {me.isError && (
        <ErrorState
          title="Could not load your account"
          error={me.error}
          onRetry={() => void me.refetch()}
        />
      )}
      {me.isSuccess && (
        <>
          <View style={styles.intro}>
            <Text variant="title">{greeting(me.data.name)}</Text>
            <Text tone="muted">You are signed in. The app’s features will appear here.</Text>
          </View>
          <Button
            label="Account and settings"
            variant="secondary"
            icon="settings-outline"
            testID="home-settings"
            onPress={() => {
              router.navigate('/settings');
            }}
          />
        </>
      )}
    </Screen>
  );
}
