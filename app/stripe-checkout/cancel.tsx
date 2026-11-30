import { StripeCheckoutReturn } from '@/components/StripeCheckoutReturn';

export default function CancelCheckout() {
  return <StripeCheckoutReturn action="cancel" />;
}
