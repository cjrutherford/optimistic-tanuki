import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NavTreeNode, findAncestorIds, hasChildren } from './nav-tree.model';

let nextTreeId = 0;

/**
 * Collapsible, router-aware navigation tree of arbitrary depth.
 *
 * - `activeId` is the id of the current node (not a URL). The caller maps its
 *   route to a node id, which keeps the component independent of route shape.
 * - Ancestors of the active node open automatically until the user toggles them.
 * - Pass `expanded` to control which groups are open (then auto-expand is off and
 *   every toggle is reported through `expandedChange`); omit it for internal state.
 *
 * Host overrides (all optional): `--nav-tree-indent`, `--nav-tree-gap`,
 * `--nav-tree-row-padding-y`, `--nav-tree-row-padding-x`,
 * `--nav-tree-active-background`, `--nav-tree-hover-background`.
 */
@Component({
  selector: 'otui-nav-tree',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './nav-tree.component.html',
  styleUrls: ['./nav-tree.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavTreeComponent {
  readonly nodes = input.required<readonly NavTreeNode[]>();
  /** Id of the current node; it gets `aria-current="page"` and its ancestors open. */
  readonly activeId = input<string | null>(null);
  /** Controlled set of open group ids. Leave unset for internal state. */
  readonly expanded = input<readonly string[] | undefined>(undefined);
  readonly ariaLabel = input<string>('Navigation');
  readonly density = input<'comfortable' | 'compact'>('comfortable');
  /** Render a top-level group with exactly one leaf child as a direct link. */
  readonly collapseSingleChild = input(false);

  /** A navigable node was activated (link followed or action button pressed). */
  readonly selected = output<NavTreeNode>();
  /** The full open set after a toggle. Emitted in both controlled and internal mode. */
  readonly expandedChange = output<string[]>();

  readonly hasChildren = hasChildren;
  private readonly instanceId = nextTreeId++;
  private readonly overrides = signal<Readonly<Record<string, boolean>>>({});

  private readonly activeAncestors = computed(
    () => new Set(findAncestorIds(this.nodes(), this.activeId()))
  );

  private readonly openIds = computed(() => {
    const controlled = this.expanded();
    if (controlled) return new Set(controlled);
    const open = new Set(this.activeAncestors());
    for (const [id, value] of Object.entries(this.overrides())) {
      if (value) open.add(id);
      else open.delete(id);
    }
    return open;
  });

  panelId(id: string): string {
    return `nav-tree-${this.instanceId}-${id}`;
  }

  isExpanded(id: string): boolean {
    return this.openIds().has(id);
  }

  /** The lone leaf of a top-level group when `collapseSingleChild` applies. */
  soloChild(node: NavTreeNode, depth: number): NavTreeNode | null {
    if (!this.collapseSingleChild() || depth !== 0) return null;
    const only = node.children?.length === 1 ? node.children[0] : null;
    return only && !hasChildren(only) ? only : null;
  }

  toggle(id: string): void {
    this.setExpanded(id, !this.isExpanded(id));
  }

  expand(event: Event, id: string): void {
    event.preventDefault();
    if (!this.isExpanded(id)) this.setExpanded(id, true);
  }

  collapse(event: Event, id: string): void {
    event.preventDefault();
    if (this.isExpanded(id)) this.setExpanded(id, false);
  }

  select(node: NavTreeNode): void {
    if (!node.disabled) this.selected.emit(node);
  }

  private setExpanded(id: string, value: boolean): void {
    const next = new Set(this.openIds());
    if (value) next.add(id);
    else next.delete(id);
    if (!this.expanded()) {
      this.overrides.update((current) => ({ ...current, [id]: value }));
    }
    this.expandedChange.emit([...next]);
  }
}
