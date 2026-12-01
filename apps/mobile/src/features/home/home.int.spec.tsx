import { screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { account } from '@/test/fixtures';
import { deferred, failure, noContent, ok, stubFetch, type StubbedFetch } from '@/test/http';
import { renderWithProviders } from '@/test/render';
import { endTestSession, signInForTest } from '@/test/session';

import { HomeScreen } from './HomeScreen';

// Where a signed-in user lands: UI → account query → API client → (stubbed) API.

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  router: { navigate: jest.fn() },
}));

let fetchStub: StubbedFetch;

beforeEach(async () => {
  fetchStub = stubFetch({
    'GET /api/users/me': () => ok(account),
    'POST /api/mobile/auth/logout': () => noContent(),
  });
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  await signInForTest(fetchStub);
});

afterEach(async () => {
  await endTestSession(fetchStub);
  fetchStub.restore();
});

describe('HomeScreen', () => {
  it('greets the signed-in user by name once the account is loaded', async () => {
    const answer = deferred();
    fetchStub.on('GET /api/users/me', () => answer.promise);
    await renderWithProviders(<HomeScreen />);
    expect(screen.getByRole('progressbar', { name: 'Loading your account' })).toBeBusy();

    answer.resolve(ok(account));
    expect(await screen.findByRole('header', { name: `Hello, ${account.name}` })).toBeOnTheScreen();
    expect(screen.getByText(/features will appear here/)).toBeOnTheScreen();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('says hello without a name when the account has none', async () => {
    fetchStub.on('GET /api/users/me', () => ok({ ...account, name: '  ' }));
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByRole('header', { name: 'Hello' })).toBeOnTheScreen();
  });

  it('opens the account and the settings', async () => {
    await renderWithProviders(<HomeScreen />);
    await userEvent.press(await screen.findByRole('button', { name: 'Account and settings' }));
    expect(router.navigate).toHaveBeenCalledWith('/settings');
  });

  it('says when the account cannot be loaded, and loads it again on request', async () => {
    const answers = [failure(503, 'Maintenance'), ok(account)];
    fetchStub.on('GET /api/users/me', () => answers.shift()!);
    await renderWithProviders(<HomeScreen />);
    expect(
      await screen.findByRole('header', { name: 'Could not load your account' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/on our side/)).toBeOnTheScreen();

    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: `Hello, ${account.name}` })).toBeOnTheScreen();
  });
});
