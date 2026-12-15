import { TenantResolverService } from '../../guards/tenant-context.guard';

/** Bind an explicit deployment host to each municipality. Never select a town from the body. */
export function configureCivicLocalities(
  resolver: TenantResolverService,
  config: string | undefined
) {
  const entries: unknown = JSON.parse(config?.trim() || '[]');
  if (!Array.isArray(entries))
    throw Error('CIVIC_LOCALITIES must be an array.');
  for (const entry of entries) {
    const { tenantId, host, name, staffUserIds = [] } = entry;
    if (
      typeof tenantId !== 'string' ||
      !/^[a-z0-9_-]{1,128}$/.test(tenantId) ||
      typeof host !== 'string' ||
      !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(host) ||
      typeof name !== 'string' ||
      !name.trim() ||
      !Array.isArray(staffUserIds) ||
      !staffUserIds.every(
        (id: unknown) => typeof id === 'string' && id.trim()
      ) ||
      resolver.getRule(tenantId) ||
      resolver
        .getAllRules()
        .some((rule) =>
          [...rule.hostPatterns, ...rule.cnameDomains].includes(host)
        )
    ) {
      throw Error('Invalid or conflicting CIVIC_LOCALITIES registration.');
    }
    resolver.registerRule({
      tenantId,
      name,
      hostPatterns: [host],
      cnameDomains: [],
      metadata: { civicStaffUserIds: staffUserIds },
    });
  }
  return resolver;
}
