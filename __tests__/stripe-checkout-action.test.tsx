import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StripeCheckoutAction } from '@/components/StripeCheckoutAction';

const bookingId = '440ae453-80d7-4057-8d55-3a6e3a2e1651';
const travelerId = 'fixture-traveler';
const mockReplace = jest.fn();
const mockFetch = jest.fn();
const mockGetToken = jest.fn();
const mockAssign = jest.fn();

jest.mock('react-native/Libraries/Utilities/Platform', () => ({ default: { OS: 'web', select: (choices: Record<string, unknown>) => choices.web ?? choices.default } }));
jest.mock('expo/virtual/env', () => ({
  get env() { return process.env; },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ title, onPress, disabled }: { title: string; onPress: () => void; disabled: boolean }) => {
    const { Text, Pressable } = require('react-native');
    return <Pressable accessible accessibilityRole="button" disabled={disabled} onPress={onPress}><Text>{title}</Text></Pressable>;
  },
}));
jest.mock('@/constants/api', () => ({
  API_BASE_URL: 'https://api-staging.tirak.app',
  apiUrl: (path: string) => 'https://api-staging.tirak.app' + path,
}));
const mockGetAuthState = jest.fn();
jest.mock('@/stores/auth-store', () => ({ useAuthStore: { getState: () => mockGetAuthState() } }));
jest.mock('@/utils/secure-storage', () => ({
  secureStorage: { getItemAsync: (...args: unknown[]) => mockGetToken(...args) },
}));

const status = {
  bookingId, bookingStatus: 'confirmed', currency: 'THB', amountSatang: 123456, paymentStatus: 'not_started',
};
const url = 'https://checkout.stripe.com/g/pay/cs_test_fixture#fragment';
const reply = (body: unknown, code = 200) => ({
  status: code,
  ok: code >= 200 && code < 300,
  json: async () => body,
});
const previousFetch = global.fetch;
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const previousEnv = process.env;

function renderAction() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <StripeCheckoutAction bookingId={bookingId} travelerId={travelerId} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  process.env = { ...previousEnv, EXPO_PUBLIC_ENV_NAME: 'staging', EXPO_PUBLIC_STRIPE_CHECKOUT_STARTS: 'true' };
  global.fetch = mockFetch;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { assign: mockAssign } } });
  mockGetToken.mockResolvedValue('synthetic-token');
  mockGetAuthState.mockReturnValue({ isAuthenticated: true, user: { id: travelerId, userType: 'customer' } });
});

afterEach(() => {
  process.env = previousEnv;
  global.fetch = previousFetch;
  if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

test.each(['false', undefined])('paused flag %p hides the action and makes no request', async (flag) => {
  if (flag === undefined) Reflect.deleteProperty(process.env, 'EXPO_PUBLIC_STRIPE_CHECKOUT_STARTS');
  else process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_STARTS = flag;
  renderAction();
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockGetToken).not.toHaveBeenCalled();
  expect(mockFetch).not.toHaveBeenCalled();
});

test('production stays hidden with the action flag set', () => {
  process.env.EXPO_PUBLIC_ENV_NAME = 'production';
  renderAction();
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockFetch).not.toHaveBeenCalled();
});

test.each([
  reply({ error: 'not_found' }, 404),
  reply({ ...status, bookingId: 'other-booking' }),
  reply({ ...status, bookingStatus: 'pending' }),
  reply({ ...status, paymentStatus: 'paid' }),
])('requires the owner status of a payable confirmed booking', async (response) => {
  mockFetch.mockResolvedValueOnce(response);
  renderAction();
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('button')).toBeNull();
});

test('posts only the card method once and opens the validated URL', async () => {
  mockFetch.mockResolvedValueOnce(reply(status))
    .mockResolvedValueOnce(reply({ ...status, paymentStatus: 'open', checkoutUrl: url }));
  renderAction();
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  const button = await screen.findByText('stripeAction.payByCard');
  await act(async () => { fireEvent.press(button); fireEvent.press(button); });
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(mockFetch).toHaveBeenLastCalledWith(
    'https://api-staging.tirak.app/api/payments/stripe-checkout/' + bookingId + '/start',
    expect.objectContaining({ method: 'POST', body: '{"method":"card"}', redirect: 'error' }),
  );
  expect(mockAssign).toHaveBeenCalledWith(url);
});

test('hides the action if the Worker reports starts paused', async () => {
  mockFetch.mockResolvedValueOnce(reply(status))
    .mockResolvedValueOnce(reply({ error: 'checkout_disabled' }, 503));
  renderAction();
  fireEvent.press(await screen.findByText('stripeAction.payByCard'));
  await screen.findByText('stripeAction.paused');
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockAssign).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

test.each(['off-host URL', 'lost response', 'creating'])('recovers via status on %s without retrying start', async (failure) => {
  mockFetch.mockResolvedValueOnce(reply(status));
  if (failure === 'lost response') mockFetch.mockRejectedValueOnce(new Error('connection lost'));
  else if (failure === 'creating') mockFetch.mockResolvedValueOnce(reply({ ...status, paymentStatus: 'creating' }, 202));
  else mockFetch.mockResolvedValueOnce(reply({ ...status, paymentStatus: 'open', checkoutUrl: 'https://other.example/' }));
  renderAction();
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  const button = await screen.findByText('stripeAction.payByCard');
  await act(async () => fireEvent.press(button));
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(mockAssign).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/stripe-checkout/return', params: { bookingId } });
});
