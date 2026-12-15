import { Injectable } from '@nestjs/common';
import { CheckoutEntity } from './entities/checkout.entity';

export interface Session {
  id: string;
  livemode: boolean;
  client_reference_id: string;
  currency: string;
  amount_total: number;
  status: string;
  payment_status: string;
  payment_intent: string | null;
  url: string | null;
}
interface Refund {
  id: string;
  payment_intent: string;
  amount: number;
  currency: string;
  status: string;
}
export class CheckoutError extends Error {}

@Injectable()
export class TestStripe {
  get enabled() {
    const origin = process.env.STORE_PUBLIC_URL;
    if (
      !origin ||
      process.env.STORE_CHECKOUT_MODE !== 'stripe-test' ||
      !process.env.STORE_STRIPE_TEST_KEY?.startsWith('sk_test_')
    )
      return false;
    try {
      const url = new URL(origin);
      return (
        url.origin === origin &&
        (url.protocol === 'https:' ||
          ['localhost', '127.0.0.1'].includes(url.hostname))
      );
    } catch {
      return false;
    }
  }
  private async call<T>(
    path: string,
    fields?: Record<string, string>,
    key?: string
  ): Promise<T> {
    if (!this.enabled) throw new CheckoutError('Test checkout is unavailable.');
    const res = await fetch('https://api.stripe.com/v1/' + path, {
      method: fields ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Bearer ' + process.env.STORE_STRIPE_TEST_KEY,
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: fields ? new URLSearchParams(fields) : undefined,
    });
    if (!res.ok)
      throw new CheckoutError(
        'Stripe test request could not be confirmed. Retry this checkout.'
      );
    return (await res.json()) as T;
  }
  open(row: CheckoutEntity) {
    const url = process.env.STORE_PUBLIC_URL + '/checkout?receipt=' + row.id;
    const fields: Record<string, string> = {
      mode: 'payment',
      client_reference_id: row.id,
      'payment_method_types[0]': 'card',
      success_url: url,
      cancel_url: url,
      expires_at: String(Math.floor(row.expiresAt.getTime() / 1000)),
    };
    row.lines.forEach((line, i) => {
      const prefix = 'line_items[' + i + ']';
      fields[prefix + '[quantity]'] = String(line.quantity);
      fields[prefix + '[price_data][currency]'] = 'usd';
      fields[prefix + '[price_data][unit_amount]'] = String(
        line.unitPriceCents
      );
      fields[prefix + '[price_data][product_data][name]'] = line.name;
    });
    return this.call<Session>(
      'checkout/sessions',
      fields,
      'store-open-' + row.id
    );
  }
  read(id: string) {
    return this.call<Session>('checkout/sessions/' + encodeURIComponent(id));
  }
  expire(id: string) {
    return this.call<Session>(
      'checkout/sessions/' + encodeURIComponent(id) + '/expire',
      {},
      'store-expire-' + id
    );
  }
  readRefund(id: string) {
    return this.call<Refund>('refunds/' + encodeURIComponent(id));
  }
  refund(row: CheckoutEntity) {
    return this.call<Refund>(
      'refunds',
      { payment_intent: row.intentId!, amount: String(row.amountCents) },
      'store-refund-' + row.id
    );
  }
}
