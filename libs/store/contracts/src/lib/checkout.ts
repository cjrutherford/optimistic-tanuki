export const StoreCheckoutCommand = { cmd: 'store.checkout.test' };
export type StorePurchase =
  | {
      kind: 'product';
      items: { productId: string; quantity: number; priceCents: number }[];
      catalogId?: string;
    }
  | {
      kind: 'booking';
      resourceId: string;
      startTime: string;
      endTime: string;
      amountCents: number;
      title: string;
    }
  | { kind: 'donation'; amountCents: number };
export type CheckoutRequest =
  | { action: 'available' }
  | {
      action: 'start';
      userId: string;
      requestId: string;
      purchase: StorePurchase;
    }
  | { action: 'read' | 'cancel' | 'refresh'; userId: string; id: string }
  | { action: 'refund' | 'fulfill'; id: string };
