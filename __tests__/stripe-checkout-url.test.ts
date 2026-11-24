import { validateStripeCheckoutUrl } from '@/utils/stripe-checkout-url';

describe('Stripe Checkout launch URL', () => {
  test.each([
    'https://checkout.stripe.com/c/pay/cs_test_fixture#fixture-fragment',
    'HTTPS://CHECKOUT.STRIPE.COM:443/c/pay/cs_test_fixture?source=fixture',
  ])('preserves the approved URL verbatim (%s)', (value) => {
    expect(validateStripeCheckoutUrl(value)).toBe(value);
  });

  test.each([
    undefined,
    null,
    { url: 'https://checkout.stripe.com/c/pay/cs_test_fixture' },
    '',
    '/c/pay/cs_test_fixture',
    '//checkout.stripe.com/c/pay/cs_test_fixture',
    'http://checkout.stripe.com/c/pay/cs_test_fixture',
    'https://stripe.example/c/pay/cs_test_fixture',
    'https://checkout.stripe.com.example/c/pay/cs_test_fixture',
    'https://checkout.stripe.com./c/pay/cs_test_fixture',
    'https://checkout.stripe.com:444/c/pay/cs_test_fixture',
    'https://checkout.stripe.com@stripe.example/c/pay/cs_test_fixture',
    'https://traveler@checkout.stripe.com/c/pay/cs_test_fixture',
    'https://@checkout.stripe.com/c/pay/cs_test_fixture',
    'https://checkout%2estripe.com/c/pay/cs_test_fixture',
    'https://checkout.stripe.com\\c\\pay\\cs_test_fixture',
    'https://checkout.stripe.com/c/pay/cs_test_fixture\\tail',
    ' https://checkout.stripe.com/c/pay/cs_test_fixture',
    'https://checkout.stripe.com/c/pay/cs_test_fixture\n',
  ])('refuses an unapproved destination (%p)', (value) => {
    expect(validateStripeCheckoutUrl(value)).toBeNull();
  });
});
