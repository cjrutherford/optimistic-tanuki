import { createHash, createPublicKey, verify } from 'node:crypto';
import { requireBank } from './bank-token';
import { currencyCode } from './exact-money';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import {
  BankConnectionExchangeDto,
  BankConnectionLinkTokenDto,
  BankConnectionStatus,
  BankLinkTokenResponseDto,
  BankProviderAccountDto,
} from '@optimistic-tanuki/models';

type PlaidExchangeResult = {
  accessToken: string;
  itemId: string;
  institutionId?: string;
  institutionName?: string;
  accounts: BankProviderAccountDto[];
};

@Injectable()
export class PlaidBankProviderService {
  private readonly clientId = process.env.PLAID_CLIENT_ID ?? '';
  private readonly secret = process.env.PLAID_SECRET ?? '';

  private readonly clientName =
    process.env.PLAID_CLIENT_NAME ?? 'Fin Commander';

  private async request<T>(
    path: string,
    body: Record<string, unknown>
  ): Promise<T> {
    if (!this.clientId || !this.secret) {
      throw new InternalServerErrorException(
        'Plaid is not configured. Set PLAID_CLIENT_ID and PLAID_SECRET.'
      );
    }

    requireBank();
    const response = await fetch(`https://sandbox.plaid.com${path}`, {
      signal: AbortSignal.timeout(12000),
      redirect: 'error',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: this.clientId,
        secret: this.secret,
        ...body,
      }),
    });

    if (!response.ok) {
      throw new InternalServerErrorException(
        `Plaid request failed: ${response.status}`
      );
    }

    return (await response.json()) as T;
  }

  async createLinkToken(
    payload: BankConnectionLinkTokenDto & {
      userId: string;
      profileId: string;
    },
    accessToken?: string
  ): Promise<BankLinkTokenResponseDto> {
    const result = await this.request<{
      link_token: string;
      expiration?: string;
    }>('/link/token/create', {
      client_name: this.clientName,
      language: 'en',
      country_codes: ['US'],
      user: {
        client_user_id: `${payload.userId}:${payload.profileId}`,
      },
      ...(accessToken
        ? { access_token: accessToken }
        : {
            products: ['transactions'],
            account_filters: {
              depository: { account_subtypes: ['checking', 'savings'] },
            },
          }),
      redirect_uri: process.env.PLAID_REDIRECT_URI || undefined,
      webhook: process.env.PLAID_WEBHOOK_URL || undefined,
    });

    return {
      provider: 'plaid',
      linkToken: result.link_token,
      expiration: result.expiration,
    };
  }

  async exchangePublicToken(
    payload: BankConnectionExchangeDto
  ): Promise<PlaidExchangeResult> {
    const exchange = await this.request<{
      access_token: string;
      item_id: string;
    }>('/item/public_token/exchange', {
      public_token: payload.publicToken,
    });

    try {
      return {
        accessToken: exchange.access_token,
        itemId: exchange.item_id,
        institutionId: payload.institutionId,
        institutionName: payload.institutionName,
        accounts: await this.getAccounts(exchange.access_token),
      };
    } catch (error) {
      await this.removeItem(exchange.access_token);
      throw error;
    }
  }

  async removeItem(accessToken: string) {
    await this.request('/item/remove', { access_token: accessToken });
  }

  async verifyWebhook(
    raw: string,
    signature: string
  ): Promise<Record<string, unknown>> {
    const parts = signature.split('.');
    if (
      parts.length !== 3 ||
      signature.length > 4096 ||
      !raw ||
      Buffer.byteLength(raw) > 65536
    )
      throw new Error('Invalid webhook.');
    const [header, body, sig] = parts;
    const { alg, kid } = JSON.parse(
      Buffer.from(header, 'base64url').toString()
    );
    if (alg !== 'ES256' || typeof kid !== 'string' || !kid || kid.length > 256)
      throw new Error('Invalid header.');
    const { key } = await this.request<{
      key: {
        kty: string;
        crv: string;
        kid: string;
        alg: string;
        x: string;
        y: string;
        expired_at: number | null;
      };
    }>('/webhook_verification_key/get', { key_id: kid });
    if (
      key.kty !== 'EC' ||
      key.crv !== 'P-256' ||
      key.alg !== 'ES256' ||
      key.kid !== kid ||
      key.expired_at != null ||
      !verify(
        'sha256',
        Buffer.from(header + '.' + body),
        {
          key: createPublicKey({ key, format: 'jwk' }),
          dsaEncoding: 'ieee-p1363',
        },
        Buffer.from(sig, 'base64url')
      )
    )
      throw new Error('Invalid signature.');
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    const age = Date.now() / 1000 - claims.iat;
    if (
      !Number.isInteger(claims.iat) ||
      age > 300 ||
      age < -30 ||
      claims.request_body_sha256 !==
        createHash('sha256').update(raw).digest('hex')
    )
      throw new Error('Invalid webhook claims.');
    return JSON.parse(raw);
  }

  async getAccounts(accessToken: string): Promise<BankProviderAccountDto[]> {
    const accountsResponse = await this.request<{
      accounts: Array<{
        account_id: string;
        balances: { current: number | null; iso_currency_code?: string | null };
        mask?: string;
        name: string;
        subtype?: string;
        type?: string;
      }>;
    }>('/accounts/get', {
      access_token: accessToken,
    });

    if (
      accountsResponse.accounts.some(
        (a) =>
          !currencyCode(a.balances.iso_currency_code) ||
          !Number.isFinite(a.balances.current)
      )
    ) {
      throw new InternalServerErrorException(
        'Bank account balance or currency is unavailable.'
      );
    }
    return accountsResponse.accounts.map((account) => ({
      providerAccountId: account.account_id,
      name: account.name,
      mask: account.mask,
      subtype: account.subtype,
      type: account.type,
      balance: Number(account.balances.current ?? 0),
      currency: currencyCode(account.balances.iso_currency_code)!,
    }));
  }

  async syncTransactions(
    accessToken: string,
    cursor?: string | null
  ): Promise<{
    nextCursor: string | null;
    removedIds: string[];
    transactions: Array<{
      externalTransactionId: string;
      providerAccountId: string;
      amount: number;
      type: 'credit' | 'debit';
      category: string;
      description: string;
      transactionDate: Date;
      pending: boolean;
    }>;
  }> {
    const added: Array<{
      transaction_id: string;
      account_id: string;
      amount: number;
      date: string;
      merchant_name?: string;
      name: string;
      category?: string[];
      pending: boolean;
    }> = [];

    const removedIds = new Set<string>();
    let hasMore = true;
    let nextCursor = cursor ?? null;
    const visited = new Set<string | null>();
    while (hasMore) {
      if (visited.has(nextCursor) || visited.size >= 100)
        throw new InternalServerErrorException(
          'Bank sync cursor did not advance.'
        );
      visited.add(nextCursor);
      const response = await this.request<{
        added: typeof added;
        modified?: typeof added;
        removed?: Array<{ transaction_id: string }>;
        has_more: boolean;
        next_cursor: string | null;
      }>('/transactions/sync', {
        access_token: accessToken,
        cursor: nextCursor ?? undefined,
      });

      added.push(...response.added, ...(response.modified ?? []));
      for (const removed of response.removed ?? [])
        removedIds.add(removed.transaction_id);
      if (
        response.has_more &&
        (!response.next_cursor || response.next_cursor === nextCursor)
      ) {
        throw new InternalServerErrorException(
          'Bank sync cursor did not advance.'
        );
      }
      hasMore = response.has_more;
      nextCursor = response.next_cursor;
    }

    return {
      nextCursor,
      removedIds: [...removedIds],
      transactions: added.map((transaction) => ({
        externalTransactionId: transaction.transaction_id,
        providerAccountId: transaction.account_id,
        amount: Number(transaction.amount),
        type: Number(transaction.amount) < 0 ? 'credit' : 'debit',
        category: transaction.category?.[0] ?? 'Imported',
        description: transaction.merchant_name ?? transaction.name,
        transactionDate: new Date(transaction.date),
        pending: transaction.pending,
      })),
    };
  }

  mapWebhookStatus(code?: string): BankConnectionStatus {
    if (code === 'ERROR') {
      return BankConnectionStatus.SYNC_ERROR;
    }

    if (code === 'PENDING_EXPIRATION') {
      return BankConnectionStatus.NEEDS_REAUTH;
    }

    return BankConnectionStatus.HEALTHY;
  }
}
