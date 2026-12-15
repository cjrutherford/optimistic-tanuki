// A lost HTTP response must not turn a retry into a second inquiry.
// Keep only a random key in memory. The server also binds it to the payload.
export class IntakeAttempt {
  private key?: string;
  options() {
    this.key ??= Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (byte) => byte.toString(16).padStart(2, '0')
    ).join('');
    return { headers: { 'Idempotency-Key': this.key } };
  }
  complete() {
    this.key = undefined;
  }
}

export interface IntakeReceipt {
  leadId?: string | null;
}
export function hasLead(receipt: IntakeReceipt | null): boolean {
  return typeof receipt?.leadId === 'string' && !!receipt.leadId.trim();
}
