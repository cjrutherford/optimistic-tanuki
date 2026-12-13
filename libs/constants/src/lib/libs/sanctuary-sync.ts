/** Commands handled by the account-owned sanctuary snapshot service. */
export const SanctuarySyncCommands = {
  SNAPSHOT: 'SANCTUARY_SYNC_SNAPSHOT',
};

export type SanctuaryCompanionSnapshot = {
  speciesId: string;
  name: string;
  [key: string]: unknown;
};

export type SanctuarySnapshot = {
  schema: 1;
  savedAt: number;
  activeSlot: number;
  sanctuary: SanctuaryCompanionSnapshot[];
  codex: Record<string, unknown>;
  settings: Record<string, unknown>;
  driftfall: Record<string, unknown>;
  sitterVisits: unknown[];
  boutique: Record<string, unknown> | null;
};

export type SanctuarySyncResult = {
  accountId: string;
  revision: number;
  updatedAt: string | null;
  snapshot: SanctuarySnapshot | null;
  recovery: SanctuarySnapshot | null;
};

export type SanctuarySyncWrite = {
  baseRevision: number;
  snapshot: SanctuarySnapshot;
  preserveCurrent?: true;
  recovery?: SanctuarySnapshot;
};

export type SanctuarySyncActor = { userId: string };
