/** Accessible, visual badge shown at the trailing edge of a node. */
export interface NavTreeBadge {
  /** Short visible text, e.g. `3`, `99+` or `!`. */
  text: string;
  /** Accessible name announced instead of the visible text. */
  label: string;
  /** `attention` is the filled default; `unavailable` is an outlined "could not load" mark. */
  tone?: 'default' | 'attention' | 'unavailable';
}

/** One entry in a {@link NavTreeComponent}. Depth is unlimited. */
export interface NavTreeNode {
  /** Unique across the whole tree; matched by `activeId` and `expanded`. */
  id: string;
  label: string;
  /** Short glyph or emoji, decorative (hidden from assistive tech). */
  icon?: string;
  /** Router link (string or command array). Omit for groups and pure actions. */
  href?: string | unknown[];
  queryParams?: Record<string, string>;
  children?: NavTreeNode[];
  badge?: NavTreeBadge;
  /** Not navigable: rendered with `aria-disabled`, no link, no `selected` event. */
  disabled?: boolean;
  /**
   * Still navigable, but dimmed and marked `aria-disabled="true"` (e.g. a link
   * that leads to a picker instead of its real page). Unlike `disabled`, it
   * renders as a link and emits `selected`.
   */
  muted?: boolean;
  /** Short explanation shown beside the label (e.g. why a node is disabled). */
  hint?: string;
  /** Longer description, exposed as the node's tooltip. */
  description?: string;
}

/** True when the node has at least one child. */
export function hasChildren(node: NavTreeNode): boolean {
  return !!node.children && node.children.length > 0;
}

/**
 * Ids of every ancestor of `activeId`, outermost first. Empty when the node is
 * top level or absent. The node itself is not included.
 */
export function findAncestorIds(
  nodes: readonly NavTreeNode[],
  activeId: string | null | undefined
): string[] {
  if (!activeId) return [];
  const walk = (
    list: readonly NavTreeNode[],
    trail: string[]
  ): string[] | null => {
    for (const node of list) {
      if (node.id === activeId) return trail;
      if (node.children) {
        const found = walk(node.children, [...trail, node.id]);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(nodes, []) ?? [];
}

/** A node in render order together with its depth (0 = top level). */
export interface NavTreeRow {
  node: NavTreeNode;
  depth: number;
}

/** Rows that are currently visible, given the set of expanded ids. */
export function flattenVisible(
  nodes: readonly NavTreeNode[],
  expandedIds: ReadonlySet<string>,
  depth = 0
): NavTreeRow[] {
  const rows: NavTreeRow[] = [];
  for (const node of nodes) {
    rows.push({ node, depth });
    if (hasChildren(node) && expandedIds.has(node.id)) {
      rows.push(...flattenVisible(node.children ?? [], expandedIds, depth + 1));
    }
  }
  return rows;
}
