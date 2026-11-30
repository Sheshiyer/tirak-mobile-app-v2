import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Platform, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { API_BASE_URL, apiUrl } from '@/constants/api';
import { useAuthStore } from '@/stores/auth-store';
import { secureStorage } from '@/utils/secure-storage';
import { validateStripeCheckoutUrl } from '@/utils/stripe-checkout-url';
import { checkoutReturnTarget, isCheckoutReturnEnabled } from '@/utils/stripe-return';

function isStripeCheckoutActionEnabled() {
  return Platform.OS === 'web' && isCheckoutReturnEnabled(API_BASE_URL)
    && process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_STARTS === 'true';
}

type Props = { bookingId: string; travelerId: string };

export function StripeCheckoutAction(props: Props) {
  if (!isStripeCheckoutActionEnabled() || !checkoutReturnTarget('return', props.bookingId)) {
    return null;
  }

  return <CheckoutButton key={props.travelerId + ':' + props.bookingId} {...props} />;
}

function isCurrentTraveler(travelerId: string) {
  const { isAuthenticated, user } = useAuthStore.getState();
  return isAuthenticated && user?.userType === 'customer' && user.id === travelerId;
}

async function checkoutRequest({ bookingId, travelerId }: Props, action: 'status' | 'start', signal: AbortSignal) {
  const token = await secureStorage.getItemAsync('authToken');
  if (!token || signal.aborted || !isCurrentTraveler(travelerId)) return null;

  return fetch(apiUrl('/api/payments/stripe-checkout/' + bookingId + '/' + action), {
    headers: {
      Authorization: 'Bearer ' + token,
      ...(action === 'start' ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(action === 'start' ? { method: 'POST', body: JSON.stringify({ method: 'card' }) } : {}),
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
}

function isPayableStatus(status: unknown, bookingId: string) {
  if (!status || typeof status !== 'object') return false;
  const value = status as Record<string, unknown>;
  return value.bookingId === bookingId && value.bookingStatus === 'confirmed'
    && value.currency === 'THB' && typeof value.amountSatang === 'number'
    && Number.isSafeInteger(value.amountSatang) && value.amountSatang > 0
    && (value.paymentStatus === 'not_started' || value.paymentStatus === 'open');
}

function CheckoutButton({ bookingId, travelerId }: Props) {
  const router = useRouter();
  const { t } = useTranslation();
  const [state, setState] = useState<'ready' | 'starting' | 'paused'>('ready');
  const activeStart = useRef<AbortController | null>(null);
  useEffect(() => () => activeStart.current?.abort(), []);

  const eligibility = useQuery({
    queryKey: ['stripe-checkout-eligibility', travelerId, bookingId],
    queryFn: async ({ signal }) => {
      const response = await checkoutRequest({ bookingId, travelerId }, 'status', signal);
      return !!response?.ok && isPayableStatus(await response.json(), bookingId);
    },
    retry: false,
    gcTime: 0,
  });

  if (state === 'paused') {
    return <Text accessibilityLiveRegion="polite">{t('stripeAction.paused')}</Text>;
  }
  if (!eligibility.data || eligibility.isError) return null;

  async function start() {
    if (activeStart.current || state !== 'ready' || !isStripeCheckoutActionEnabled()) return;
    const controller = new AbortController();
    activeStart.current = controller;
    setState('starting');
    const isCurrent = () => !controller.signal.aborted && isCurrentTraveler(travelerId);

    try {
      const response = await checkoutRequest({ bookingId, travelerId }, 'start', controller.signal);
      const result = await response?.json();
      if (!isCurrent()) return;
      if (!response || (response.status === 503 && result?.error === 'checkout_disabled')
        || [400, 401, 403, 404, 409].includes(response.status)) {
        setState('paused');
        return;
      }
      const url = validateStripeCheckoutUrl(result?.checkoutUrl);
      if (response.status === 200 && result?.paymentStatus === 'open' && isPayableStatus(result, bookingId) && url
        && /^\/[cg]\/pay\/cs_test_[A-Za-z0-9]+$/.test(new URL(url).pathname)) {
        window.location.assign(url);
        return;
      }
    } catch {
      // A lost response can follow a successful server claim. Recover by reading status.
    }
    if (!isCurrent()) return;
    const target = checkoutReturnTarget('return', bookingId);
    if (target) router.replace(target);
  }

  return (
    <Button
      title={t('stripeAction.payByCard')}
      onPress={() => { void start(); }}
      loading={state === 'starting'}
      disabled={state === 'starting' || eligibility.isFetching}
    />
  );
}
