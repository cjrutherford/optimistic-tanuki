/** Shown wherever a community's owner-only controls are withheld. */
export const NOT_OWNER_NOTE =
  "You don't own this community, so you can't change it here. Only its owner can approve members or change its settings.";

/**
 * A community is changed by its owner, whatever platform-wide permissions the
 * signed-in user holds. The social service enforces this too.
 */
export function isCommunityOwner(
  ownerId: string | null | undefined,
  userId: string | null | undefined
): boolean {
  return Boolean(ownerId && userId && ownerId === userId);
}
