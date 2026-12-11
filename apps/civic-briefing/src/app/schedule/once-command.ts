export interface OnceCommandAction {
  town: string;
  action: string;
}

export interface OnceCommandOutcome {
  unknownTowns: string[];
  exitCode: 0 | 1;
}

export function classifyOnceCommand(
  requestedTowns: readonly string[],
  availableTowns: readonly string[],
  actions: readonly OnceCommandAction[]
): OnceCommandOutcome {
  const available = new Set(availableTowns);
  const unknownTowns = requestedTowns.filter((town) => !available.has(town));
  const failedAction = actions.some(({ action }) =>
    /\b(?:failed|failure|blocked|deferred|overlap|incomplete)\b|skipped-overlap|backfill stopped/iu.test(
      action
    )
  );
  return {
    unknownTowns,
    exitCode: unknownTowns.length || failedAction ? 1 : 0,
  };
}
