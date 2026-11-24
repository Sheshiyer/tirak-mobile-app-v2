const CHECKOUT_ORIGIN = /^https:\/\/checkout\.stripe\.com(?::443)?\//i;
const INVALID_URL_CHARACTERS = /[\s\x00-\x1f\x7f\\]/;

/** Returns the original hosted Checkout URL, including its session fragment. */
export function validateStripeCheckoutUrl(value: unknown): string | null {
  // Match the full authority before the path without relying on platform URL normalization.
  if (typeof value !== 'string' || INVALID_URL_CHARACTERS.test(value)) {
    return null;
  }

  return CHECKOUT_ORIGIN.test(value) ? value : null;
}
