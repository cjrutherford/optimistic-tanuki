# FinCommander bank integration handoff

**Paused for sandbox qualification.** Live banking is disabled. The current release candidate supports manual ledgers and CSV imports. No live account or external Plaid sandbox was used in this rehearsal.

## Operator setup for a future sandbox run

Use an isolated finance database. Synthetic balances and transaction history appear in ordinary workspace summaries, so keep sandbox identities separate from real ledgers. Supply settings to the finance service through a private runtime secret store. Never put bank credentials or tokens into source control or client configuration.

| Finance setting                     | Meaning                                                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| FINANCE_BANKING_MODE                | Set to sandbox for the isolated test. Any other value leaves linking disabled.                                             |
| PLAID_ENV                           | Use sandbox. Production and development hosts are blocked.                                                                 |
| PLAID_CLIENT_ID and PLAID_SECRET    | Use the developer's Plaid sandbox credentials.                                                                             |
| FINANCE_BANK_ACTIVE_KEY             | Key identifier using 1–32 uppercase letters, digits or underscores.                                                        |
| FINANCE*BANK_KEY*&lt;identifier&gt; | Supply 32 random bytes encoded as 64 hexadecimal characters, independently of the Plaid credentials.                       |
| PLAID_WEBHOOK_URL                   | For notification testing, register the externally reachable HTTPS gateway route ending in /api/finance/bank/webhook/plaid. |
| PLAID_REDIRECT_URI                  | Optional registered redirect for OAuth testing. Browser handoff and return still need qualification.                       |

The authenticated capabilities endpoint returns a boolean. When banking is unavailable, the manual account list still loads. The client can request a new Link session or an update session for an existing scoped connection. The server chooses the redirect and webhook destinations. The sandbox flow requests Transactions and filters for checking and savings accounts.

New access tokens use AES-256-GCM with a fresh nonce and are bound to the item, user, profile, entity and application. To rotate encryption keys, install both keys, change the active identifier, then sync every active connection. Successful sync re-encrypts the token. Verify that no active envelopes use the old identifier before retiring it and retain recovery keys for protected backups. Pre-existing plaintext records fail closed. Inventory and migrate or revoke those separately before enabling banking. Changing the local encryption key does not rotate Plaid-issued credentials.

## Local checks

The test provider returned synthetic transactions against a real PostgreSQL 17 database migrated from empty. It exercised first sync, EUR business-account mapping, delayed historical activity, rejection of manual balance changes, rollback on an invalid snapshot, webhook-triggered sync, denied tenant access, scoped reconnect and remote removal failure followed by a successful retry. After an initial 25 debit and a later backfill, the current bank snapshot remained 100. Transaction rows, balances, the new cursor and the refreshed encrypted token commit together. Manual ledgers still apply debit and credit deltas.

Local signing tests used generated P-256 keys and a mocked verification-key response. They covered altered bytes, bad signatures, incorrect algorithms and stale or future timestamps. The gateway preserves the signed body and bounds request size. The finance service validates the signature before interpreting events. Scheduled delivery and replay behavior still require external testing.

Relevant implementation references include [Plaid webhook verification](https://plaid.com/docs/api/webhooks/webhook-verification/), [transaction synchronization](https://plaid.com/docs/api/products/transactions/) and [item removal](https://plaid.com/docs/api/items/). Disconnect requests provider removal before clearing local credentials. Imported history remains in the ledger.

## Resume criteria

1. Run Plaid Sandbox with test identities, production-like TLS, a real callback and verified notification delivery. Exercise pending-to-posted changes, duplicate and out-of-order notifications, provider outages, pagination restarts, update mode and expired consent.
2. Reconcile snapshot freshness and handling of concurrent account changes. Test linking again after removal and recovery when provider revocation succeeds but local persistence fails. The implementation currently processes notifications synchronously. Qualify retry handling, queueing, alerting and audit records before live use.
3. Review any prior unencrypted credentials, rehearse key recovery, verify log redaction, and decide retention and deletion policy. Exercise the exact deployment configuration with an isolated test account.
4. The operator must approve provider registration, terms, costs and live consent. Production host support requires a separate reviewed change. No real bank login should be shared with an agent.

## Verification result

The development stack build and six local FinCommander browser tests passed with banking disabled. Focused finance, PostgreSQL, gateway, contract, generated client, UI and import tests passed, as did affected lint targets. The provider and signing-key endpoints were simulated. No Plaid account, bank login or production deployment was used.
