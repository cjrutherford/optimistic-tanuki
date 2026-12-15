import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { VaultDocumentEntity } from '@optimistic-tanuki/business-security';

type Context = Pick<
  VaultDocumentEntity,
  'tenantId' | 'documentId' | 'documentHash' | 'fileName' | 'mimeType' | 'kind'
>;
const prefix = 'vault:v1:';
function key() {
  const value = process.env.VAULT_DOCUMENT_KEY ?? '';
  if (!/^[a-f0-9]{64}$/i.test(value))
    throw new ServiceUnavailableException('Vault document key unavailable.');
  return Buffer.from(value, 'hex');
}
function aad(d: Context) {
  return Buffer.from(
    JSON.stringify([
      prefix,
      d.tenantId,
      d.documentId,
      d.documentHash,
      d.fileName,
      d.mimeType,
      d.kind,
    ])
  );
}
function check(d: Context, original: string) {
  const bytes = Buffer.from(original || '', 'base64');
  if (
    !bytes.length ||
    bytes.toString('base64') !== original ||
    createHash('sha256').update(bytes).digest('hex') !== d.documentHash
  )
    throw new BadRequestException('Document integrity check failed.');
}

export function seal(d: Context, original: string, text: string) {
  check(d, original);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), nonce);
  cipher.setAAD(aad(d));
  const data = Buffer.concat([
    cipher.update(JSON.stringify({ original, text }), 'utf8'),
    cipher.final(),
  ]);
  return (
    prefix +
    Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64')
  );
}

export function openArchive(d: VaultDocumentEntity): {
  text: string;
  original: string;
} {
  try {
    if (!d.contentText.startsWith(prefix)) throw new Error();
    const data = Buffer.from(d.contentText.slice(prefix.length), 'base64');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key(),
      data.subarray(0, 12)
    );
    decipher.setAAD(aad(d));
    decipher.setAuthTag(data.subarray(12, 28));
    const value = JSON.parse(
      Buffer.concat([
        decipher.update(data.subarray(28)),
        decipher.final(),
      ]).toString('utf8')
    );
    check(d, value.original);
    return value;
  } catch {
    throw new ServiceUnavailableException(
      'Original document could not be authenticated.'
    );
  }
}
