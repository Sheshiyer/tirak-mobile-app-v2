import { useQuery } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { API_BASE_URL, apiUrl } from '@/constants/api';
import { designTokens } from '@/constants/design-tokens';
import { useAuthStoreHydrated } from '@/hooks/useAuthStoreHydrated';
import { secureStorage } from '@/utils/secure-storage';
import { checkoutReturnTarget, isCheckoutReturnEnabled } from '@/utils/stripe-return';

const paymentStates = ['not_started', 'creating', 'open', 'expired', 'paid'] as const;
type PaymentStatus = typeof paymentStates[number] | 'unavailable' | 'reauthenticate' | 'pending';

async function readStatus(bookingId: string, signal: AbortSignal): Promise<PaymentStatus> {
  const token = await secureStorage.getItemAsync('authToken');
  if (!token) return 'reauthenticate';
  const response = await fetch(apiUrl('/api/payments/stripe-checkout/' + bookingId + '/status'), {
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal,
  });
  if (response.status === 401) return 'reauthenticate';
  if (response.status === 403 || response.status === 404) return 'unavailable';
  if (!response.ok) throw new Error('Unable to read the booking payment status');
  const status = await response.json();
  if (status.bookingId !== bookingId || !paymentStates.includes(status.paymentStatus)) {
    throw new Error('Unexpected booking payment status');
  }
  return status.paymentStatus;
}

export function StripeCheckoutReturn({ action }: { action: 'return' | 'cancel' }) {
  const { t } = useTranslation();
  const { bookingId } = useLocalSearchParams<{ bookingId?: string | string[] }>();
  const target = checkoutReturnTarget(action, bookingId);
  const enabled = Platform.OS === 'web' && isCheckoutReturnEnabled(API_BASE_URL);
  const { user, isHydrated, isAuthenticated } = useAuthStoreHydrated();
  const id = target?.params.bookingId;
  const canRead = enabled && isHydrated && isAuthenticated && user?.userType === 'customer' && !!id;
  const statusQuery = useQuery({
    queryKey: ['stripe-checkout-return', user?.id, id],
    queryFn: ({ signal }) => readStatus(id!, signal),
    enabled: canRead,
    gcTime: 0,
    retry: false,
  });
  const loginParams = { checkoutAction: action, bookingId: id };
  if (enabled && target && isHydrated && !isAuthenticated) {
    return <Redirect href={{ pathname: '/auth/login', params: loginParams }} />;
  }
  const state = !enabled || !target || (isHydrated && !canRead)
    ? 'unavailable' : statusQuery.isError ? 'error' : statusQuery.data ?? 'pending';

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{t('stripeReturn.title')}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.body}>{t('stripeReturn.' + state)}</Text>
        {state === 'reauthenticate' && (
          <Button title={t('stripeReturn.signIn')} onPress={() => router.replace({ pathname: '/auth/login', params: loginParams })} />
        )}
        {canRead && state !== 'reauthenticate' && (
          <Button title={t('stripeReturn.refresh')} onPress={() => { void statusQuery.refetch(); }} disabled={statusQuery.isFetching} />
        )}
        <Button title={t('stripeReturn.trips')} onPress={() => router.replace('/(app)/bookings')} variant="secondary" />
      </View>
    </View>
  );
}

const colors = designTokens.colors.semantic;
const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: colors.background },
  card: { width: '100%', maxWidth: 480, gap: 16, padding: 24, borderRadius: 16, backgroundColor: colors.surface },
  title: { fontSize: 24, fontFamily: designTokens.typography.families.heading, color: colors.text },
  body: { fontSize: 16, color: colors.textSecondary, lineHeight: 24 },
});
