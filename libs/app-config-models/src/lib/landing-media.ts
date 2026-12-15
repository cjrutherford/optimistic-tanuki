// Managed assets do not yet carry a verifiable workspace binding. A URL
// alone cannot establish permission to republish one in another workspace.
function managedPath(input: string): boolean {
  const value = input.replace(/&#(?:47|x2f);/gi, '/').replace(/[\t\r\n]/g, '');
  const normalized = value
    .replace(/%2f/gi, '/')
    .replace(/%5c/gi, '/')
    .replace(/\\/g, '/');
  const pathPattern = /(?:^|\/)api\/assets?(?:[/?#]|$)/i;
  try {
    const path = new URL(normalized, 'https://preview.invalid/').pathname;
    return pathPattern.test(decodeURIComponent(path).replace(/\/{2,}/g, '/'));
  } catch {
    return pathPattern.test(normalized.replace(/\/{2,}/g, '/'));
  }
}

export function containsManagedLandingMedia(landingPage: unknown): boolean {
  const pending = [landingPage];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    if ('sourceType' in item && item.sourceType === 'asset') return true;
    for (const [key, value] of Object.entries(item)) {
      if (typeof value !== 'string') {
        pending.push(value);
        continue;
      }
      if (
        ['src', 'imageUrl', 'backgroundImage', 'poster', 'videoUrl'].includes(
          key
        ) &&
        managedPath(value)
      )
        return true;
      if (key === 'content') {
        const attributes = /\b(?:src|poster|srcset)\s*=\s*["']?([^"'<>]+)/gi;
        let source;
        while ((source = attributes.exec(value))) {
          if (source[1].split(/[\s,]+/).some(managedPath)) return true;
        }
      }
    }
  }
  return false;
}
