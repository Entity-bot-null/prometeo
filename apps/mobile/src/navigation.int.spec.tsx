import { act, screen, userEvent } from '@testing-library/react-native';
import { Image as ExpoImage } from 'expo-image';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { redirectSystemPath } from '@/app/+native-intent';
import { linkTokens } from '@/auth/linkTokens';
import { useSessionStore } from '@/auth/session';
import { capabilitiesKey } from '@/features/auth/api';
import { useUpgradeStore } from '@/features/update/upgrade';
import { LINK_TOKEN_SCREENS } from '@/lib/links';
import { errorReporter } from '@/lib/observability';
import { queryClient } from '@/lib/query/queryClient';
import { persistentStorage, secureStorage, STORAGE_KEYS } from '@/lib/storage';
import { DEFAULT_PREFERENCES, usePreferences } from '@/store/preferences';
import { account, capabilities, session as sessionFixture, user } from '@/test/fixtures';
import { deferred, failure, noContent, ok, stubFetch, type StubbedFetch } from '@/test/http';
import { renderApp } from '@/test/router';
import { endTestSession } from '@/test/session';

// The real routes of src/app, rendered by Expo Router: which flow is
// available in which state, and how the app moves between them.

// The first render of the whole app loads and transforms every route module
// (seconds under coverage instrumentation, on a busy machine more); the
// following ones take a few hundred milliseconds.
jest.setTimeout(20_000);

let fetchStub: StubbedFetch;

beforeEach(() => {
  usePreferences.setState(DEFAULT_PREFERENCES);
  useSessionStore.setState({ status: 'restoring', endedBy: null, user: null });
  useUpgradeStore.setState({ required: false });
  queryClient.clear();
  fetchStub = stubFetch({
    'GET /api/users/me': () => ok(account),
    'GET /api/auth/capabilities': () => ok(capabilities),
    'POST /api/mobile/auth/logout': () => noContent(),
  });
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(async () => {
  await endTestSession(fetchStub);
  fetchStub.restore();
});

/** The home screen's greeting of the signed-in member: the app is open. */
const HOME_GREETING = { name: `Hello, ${account.name}` };

/** A session stored by an earlier launch of this installation. */
async function storedSession() {
  await persistentStorage.setItem(STORAGE_KEYS.installation, 'installed');
  await secureStorage.setItem(STORAGE_KEYS.refreshToken, 'refresh-0');
  fetchStub.on('POST /api/mobile/auth/refresh', () => ok(sessionFixture('1')));
}

describe('navigation', () => {
  it('walks a new user through onboarding, then sign-in, then the app', async () => {
    fetchStub.on('POST /api/mobile/auth/sign-in', () => ok(sessionFixture('1')));
    await renderApp('/');
    expect(await screen.findByTestId('onboarding-screen')).toBeOnTheScreen();

    await userEvent.press(screen.getByRole('button', { name: 'Get started' }));
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'member@example.com');
    await user.type(screen.getByLabelText('Password'), 'password');
    await user.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
    expect(screen.queryByTestId('sign-in-screen')).toBeNull();
  });

  it('restores a stored session straight into the app', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    await renderApp('/');
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
    expect(screen.queryByTestId('sign-in-screen')).toBeNull();
  });

  // A link that starts the app (a notification, a link in another app) builds
  // the navigation from its URL alone: its screen must not be the only one,
  // or Android's back button would close the app.
  it('has the home screen to go back to from a link that starts the app', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    await renderApp('/settings');
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(true);
    await act(() => {
      router.back();
    });
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
  });

  it('keeps a signed-out user out of protected screens', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await renderApp('/settings');
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('settings-screen')).toBeNull();
    expect(fetchStub.requests.some((request) => request.url.includes('/api/users/me'))).toBe(false);
  });

  it('offers only the update screen once the API refuses this app version (426)', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    fetchStub.on('GET /api/users/me', () =>
      failure(426, 'This version of the app is no longer supported'),
    );
    await renderApp('/');
    expect(await screen.findByTestId('update-required-screen')).toBeOnTheScreen();
    expect(screen.getByText('Update required')).toBeOnTheScreen();
    // A link into the app cannot get past it either.
    await renderApp('/settings');
    expect(await screen.findByTestId('update-required-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('settings-screen')).toBeNull();
  });

  it('returns to sign-in when the session ends, with nothing of it left', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    await renderApp('/');
    await screen.findByRole('header', HOME_GREETING);
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);
    const clearDisk = jest.spyOn(ExpoImage, 'clearDiskCache').mockResolvedValue(true);
    const clearMemory = jest.spyOn(ExpoImage, 'clearMemoryCache').mockResolvedValue(true);

    await act(async () => {
      await endTestSession(fetchStub);
    });
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();
    // Nothing of the session is left: only what the sign-in screen loads
    // itself, before anyone signs in (what the server offers).
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.queryKey),
    ).toEqual([capabilitiesKey]);
    expect(clearDisk).toHaveBeenCalled();
    expect(clearMemory).toHaveBeenCalled();
  });

  it('shows the next user of the device nothing of the previous one', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    await renderApp('/');
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
    await act(async () => {
      await endTestSession(fetchStub);
    });
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();

    // The next user signs in on the same device; their account is on its way.
    const next = { ...user, id: 'user-b', email: 'b@example.com', name: 'Next Person' };
    const accountOfNextUser = deferred();
    fetchStub.on('GET /api/users/me', () => accountOfNextUser.promise);
    fetchStub.on('POST /api/mobile/auth/sign-in', () => ok({ ...sessionFixture('b'), user: next }));
    const person = userEvent.setup();
    await person.type(screen.getByLabelText('Email'), next.email);
    await person.type(screen.getByLabelText('Password'), 'password');
    await person.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByRole('progressbar', { name: 'Loading your account' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(new RegExp(account.name))).toBeNull();
    await act(() => {
      accountOfNextUser.resolve(ok({ ...account, ...next }));
    });
    expect(await screen.findByRole('header', { name: 'Hello, Next Person' })).toBeOnTheScreen();
    expect(screen.queryByText(new RegExp(account.name))).toBeNull();
  });

  it('signs out even when the image cache cannot be cleared, and reports it', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    await storedSession();
    await renderApp('/');
    await screen.findByRole('header', HOME_GREETING);
    const failure = new Error('disk cache busy');
    jest.spyOn(ExpoImage, 'clearDiskCache').mockRejectedValue(failure);
    jest.spyOn(ExpoImage, 'clearMemoryCache').mockResolvedValue(true);
    const reported = jest.spyOn(errorReporter(), 'capture');

    await act(async () => {
      await endTestSession(fetchStub);
    });
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();
    expect(reported).toHaveBeenCalledWith(failure, expect.anything());
  });

  it('sends unknown routes to sign-in when signed out and home when signed in', async () => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
    const signedOut = await renderApp('/does/not/exist');
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();
    await signedOut.unmount();

    await storedSession();
    useSessionStore.setState({ status: 'restoring', endedBy: null, user: null });
    await renderApp('/does/not/exist');
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
  });
});

describe('accounts, emailed links and administration', () => {
  const TOKEN = 'Nv8_-'.repeat(9).slice(0, 43);

  beforeEach(() => {
    usePreferences.setState({ ...DEFAULT_PREFERENCES, onboardingCompleted: true });
  });

  afterEach(() => {
    for (const screenName of LINK_TOKEN_SCREENS) linkTokens.take(screenName);
  });

  it('leads from sign-in to sign-up and to password recovery', async () => {
    await renderApp('/sign-in');
    await userEvent.press(await screen.findByRole('button', { name: 'Create an account' }));
    expect(await screen.findByTestId('sign-up-screen')).toBeOnTheScreen();
    await act(() => {
      router.back();
    });
    await userEvent.press(await screen.findByRole('button', { name: 'Forgot your password?' }));
    expect(await screen.findByTestId('forgot-password-screen')).toBeOnTheScreen();
  });

  it('opens an emailed link signed out, and the confirmed sign-up leads into the app', async () => {
    // As src/app/+native-intent.tsx leaves it: the token kept, the path without it.
    expect(
      redirectSystemPath({
        path: `https://app.example.com/app/confirm-sign-up#token=${TOKEN}`,
        initial: true,
      }),
    ).toBe('/confirm-sign-up');
    fetchStub.on('POST /api/mobile/auth/sign-ups/confirm', () => ok(sessionFixture('new')));
    await renderApp('/confirm-sign-up');
    const person = userEvent.setup();
    await person.type(await screen.findByLabelText('Password'), 'the password chosen');
    await person.press(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByTestId('confirm-sign-up-done')).toBeOnTheScreen();
    expect(useSessionStore.getState().status).toBe('signedIn');
    await person.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('header', HOME_GREETING)).toBeOnTheScreen();
  });

  it('opens an emailed link over the app when signed in', async () => {
    await storedSession();
    linkTokens.keep('confirm-email-change', TOKEN);
    await renderApp('/confirm-email-change');
    expect(await screen.findByTestId('confirm-email-change-screen')).toBeOnTheScreen();
  });

  it.each([
    ['reset-password', 'reset-password-screen'],
    ['accept-invitation', 'accept-invitation-screen'],
    ['revert-email-change', 'revert-email-change-screen'],
  ] as const)('opens the %s link’s screen', async (screenName, testID) => {
    linkTokens.keep(screenName, TOKEN);
    await renderApp(`/${screenName}`);
    expect(await screen.findByTestId(testID)).toBeOnTheScreen();
  });

  it('lets no link past the update screen', async () => {
    await storedSession();
    fetchStub.on('GET /api/users/me', () => failure(426, 'Update the app'));
    await renderApp('/');
    expect(await screen.findByTestId('update-required-screen')).toBeOnTheScreen();
    linkTokens.keep('reset-password', TOKEN);
    await renderApp('/reset-password');
    expect(await screen.findByTestId('update-required-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('reset-password-screen')).toBeNull();
  });

  // The administration is reached from Settings, never by a link
  // (src/lib/links.ts accepts none of its paths).
  it('keeps a member out of the administration', async () => {
    await storedSession();
    fetchStub.on('GET /api/users', () => ok({ items: [], total: 0 }));
    await renderApp('/');
    await screen.findByRole('header', HOME_GREETING);
    await act(() => {
      router.push('/admin/users');
    });
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('users-list')).toBeNull();
    expect(fetchStub.requests.some((request) => request.url.includes('/api/users?'))).toBe(false);
  });

  it('opens the administration to an admin, and closes it when the role is gone', async () => {
    await storedSession();
    const admin = { ...user, role: 'admin' as const };
    fetchStub.on('POST /api/mobile/auth/refresh', () => ok(sessionFixture('1', admin)));
    fetchStub.on('GET /api/users', () => ok({ items: [{ ...account, role: 'admin' }], total: 1 }));
    await renderApp('/');
    await screen.findByRole('header', HOME_GREETING);
    await act(() => {
      router.push('/admin/users');
    });
    expect(await screen.findByTestId('users-list')).toBeOnTheScreen();
    fetchStub.on('GET /api/admin/invitations', () => ok({ items: [], total: 0 }));
    await act(() => {
      router.push('/admin/invitations');
    });
    expect(await screen.findByTestId('invitations-list')).toBeOnTheScreen();

    // A renewal tells the role changed on the server.
    await act(() => {
      useSessionStore.setState({ user: { ...admin, role: 'member' } });
    });
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('users-list')).toBeNull();
  });

  it('opens the account screens from settings, and a deleted account leaves for sign-in', async () => {
    await storedSession();
    fetchStub.on('POST /api/mobile/account/password', () => ok(sessionFixture('2')));
    fetchStub.on('POST /api/account/email', () => new Response(null, { status: 202 }));
    fetchStub.on('POST /api/account/deletion', () => noContent());
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons!.find((button) => button.style === 'destructive')?.onPress?.();
    });
    await renderApp('/settings');
    const typing = userEvent.setup();

    await typing.press(await screen.findByRole('button', { name: 'Change password' }));
    await typing.type(await screen.findByLabelText('Current password'), 'the password');
    await typing.type(screen.getByLabelText('New password'), 'a brand new passphrase');
    await typing.type(screen.getByLabelText('Repeat the new password'), 'a brand new passphrase');
    await typing.press(screen.getByRole('button', { name: 'Change password' }));
    await typing.press(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();

    await typing.press(await screen.findByRole('button', { name: 'Change email' }));
    await typing.type(await screen.findByLabelText('New email'), 'new@example.com');
    await typing.type(screen.getByLabelText('Current password'), 'a brand new passphrase');
    await typing.press(screen.getByRole('button', { name: 'Send the link' }));
    await typing.press(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();

    await userEvent.press(await screen.findByRole('button', { name: 'Delete account' }));
    expect(await screen.findByTestId('delete-account-screen')).toBeOnTheScreen();
    const person = userEvent.setup();
    await person.type(screen.getByLabelText('Password'), 'the password');
    await person.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(await screen.findByTestId('sign-in-screen')).toBeOnTheScreen();
    expect(useSessionStore.getState()).toEqual({
      status: 'signedOut',
      endedBy: 'user',
      user: null,
    });
  });
});
