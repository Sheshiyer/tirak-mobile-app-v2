const STAGING_API = 'https://api-staging.tirak.app';

export function isCheckoutReturnEnabled(apiOrigin: string): boolean {
  return process.env.EXPO_PUBLIC_ENV_NAME === 'staging' && apiOrigin === STAGING_API;
}

export function checkoutReturnTarget(action: unknown, bookingId: unknown) {
  if ((action !== 'return' && action !== 'cancel') || typeof bookingId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)) {
    return null;
  }
  const pathname = action === 'return' ? '/stripe-checkout/return' : '/stripe-checkout/cancel';
  return { pathname, params: { bookingId } } as const;
}
