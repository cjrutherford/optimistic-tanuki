import { Component, computed, input, output } from '@angular/core';
import {
  NavTreeComponent,
  NavTreeNode,
} from '@optimistic-tanuki/navigation-ui';
import type { NavBadge } from '../services/attention.service';
import {
  OwnerNavGroup,
  OwnerNavLeaf,
  PICK_A_TOWN,
  resolveLeafPath,
} from '../owner-nav';

/**
 * Grouped, collapsible navigation generated from `OWNER_NAV`. It is docked
 * beside the content on wide screens and becomes a modal drawer on narrow ones;
 * the shell decides which and when to close it.
 */
@Component({
  selector: 'app-owner-sidebar',
  standalone: true,
  imports: [NavTreeComponent],
  template: `
    @if (mode() === 'drawer' && open()) {
    <div class="scrim" (click)="dismissed.emit()" aria-hidden="true"></div>
    }
    <aside
      class="sidebar"
      [class.sidebar--docked]="mode() === 'docked'"
      [class.sidebar--drawer]="mode() === 'drawer'"
      [class.sidebar--open]="open()"
      [attr.aria-hidden]="open() ? null : 'true'"
      [attr.inert]="open() ? null : ''"
      (keydown.escape)="mode() === 'drawer' && dismissed.emit()"
    >
      <otui-nav-tree
        [nodes]="nodes()"
        [activeId]="activePath() ?? null"
        ariaLabel="Owner console"
        [collapseSingleChild]="true"
        (selected)="follow($event)"
      />
    </aside>
  `,
  styles: [
    `
      :host {
        display: contents;
      }

      .scrim {
        position: fixed;
        inset: 0;
        z-index: 40;
        background: color-mix(in srgb, var(--foreground) 45%, transparent);
      }

      .sidebar {
        box-sizing: border-box;
        width: 260px;
        overflow-y: auto;
        padding: 12px 8px;
        border-right: 1px solid var(--border-color);
        background: var(--surface);
        color: var(--foreground);
        font-family: var(--font-body, inherit);
        font-size: var(--type-body, 0.95rem);
      }

      .sidebar--docked {
        position: sticky;
        top: 0;
        flex: none;
        align-self: flex-start;
        max-height: 100vh;
      }

      .sidebar--docked:not(.sidebar--open) {
        display: none;
      }

      .sidebar--drawer {
        position: fixed;
        top: 0;
        bottom: 0;
        left: 0;
        z-index: 41;
        max-width: 85vw;
        transform: translateX(-100%);
        visibility: hidden;
        transition: transform 0.2s ease, visibility 0.2s;
        box-shadow: var(--personality-card-shadow, 0 8px 24px rgb(0 0 0 / 0.2));
      }

      .sidebar--drawer.sidebar--open {
        transform: none;
        visibility: visible;
      }
    `,
  ],
})
export class OwnerSidebarComponent {
  readonly groups = input.required<readonly OwnerNavGroup[]>();
  readonly activePath = input<string | undefined>();
  /** Selected town; fills `:townId` in town pages. */
  readonly townId = input<string | null>(null);
  readonly pickHint = PICK_A_TOWN;
  readonly open = input(true);
  readonly mode = input<'docked' | 'drawer'>('docked');
  /** Attention badges by `countSource` key; a source with nothing waiting has none. */
  readonly badges = input<Readonly<Record<string, NavBadge>>>({});

  /** A link was followed; the shell closes the drawer. */
  readonly selected = output<string>();
  /** Scrim click or Esc while a drawer. */
  readonly dismissed = output<void>();

  /** The tree's nodes: groups with their leaves, hrefs resolved for the selected town. */
  readonly nodes = computed<NavTreeNode[]>(() => {
    const badges = this.badges();
    return this.groups().map((group) => ({
      id: group.id,
      label: group.label,
      icon: group.icon,
      children: group.leaves.map((leaf): NavTreeNode => {
        const badge = (leaf.countSource && badges[leaf.countSource]) || null;
        const pick = this.needsPick(leaf);
        return {
          id: leaf.path,
          label: leaf.label,
          icon: leaf.icon,
          href: this.hrefOf(leaf),
          badge: badge
            ? {
                text: this.badgeText(badge),
                label: badge.label,
                tone: badge.kind === 'unavailable' ? 'unavailable' : 'default',
              }
            : undefined,
          muted: pick,
          hint: pick ? this.pickHint : undefined,
        };
      }),
    }));
  });

  follow(node: NavTreeNode): void {
    this.selected.emit(node.href as string);
  }

  /** Where a leaf goes: its route, or the picker while no town is chosen. */
  hrefOf(leaf: OwnerNavLeaf): string {
    return resolveLeafPath(leaf, this.townId()) ?? '/dashboard/towns';
  }

  badgeText(badge: NavBadge): string {
    if (badge.kind === 'unavailable') return '!';
    return badge.count > 99
      ? '99+'
      : `${badge.count}${badge.capped ? '+' : ''}`;
  }

  /** A town page with no town selected: shown disabled, links to the picker. */
  needsPick(leaf: OwnerNavLeaf): boolean {
    return !!leaf.needsTown && !this.townId();
  }
}
