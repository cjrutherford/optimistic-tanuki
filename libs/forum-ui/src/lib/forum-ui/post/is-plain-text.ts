/** True when the value holds no HTML tags (legacy plain-text content). */
export function isPlainText(value: string | null | undefined): boolean {
  return !/<\/?[a-z][^>]*>/i.test(value ?? '');
}
