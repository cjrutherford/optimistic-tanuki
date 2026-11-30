# Navigation UI

`navigation-ui` contains reusable navigation components such as app bars and sidebars. Its source lives under `libs/navigation-ui/src/lib`.

## Repo Role

- shared navigation shells and primitives
- supports consistent app navigation across Angular clients

## Key Surfaces

- app bars, sidebars, menus, and navigation shells
- layout-oriented primitives used across multiple frontends

## Documentation

- generated API reference in `ui-playground` (Storybook): `/api/navigation-ui/index.html`, linked from **Docs → API Reference**

## Nav tree

`otui-nav-tree` is a collapsible, router-aware navigation tree of arbitrary depth. Use it for grouped app navigation (groups containing links, optionally nested further). Unlike `otui-nav-sidebar`, it collapses and links through `RouterLink`.

```ts
import { NavTreeComponent, NavTreeNode } from '@optimistic-tanuki/navigation-ui';
```

### API

| Name                  | Kind   | Type                             | Default         | Notes                                                                                             |
| --------------------- | ------ | -------------------------------- | --------------- | ------------------------------------------------------------------------------------------------- |
| `nodes`               | input  | `readonly NavTreeNode[]`         | required        | The tree.                                                                                         |
| `activeId`            | input  | `string \| null`                 | `null`          | Id of the current **node** (not a URL). Gets `aria-current="page"`; its ancestors auto-expand.    |
| `expanded`            | input  | `readonly string[] \| undefined` | `undefined`     | Controlled set of open group ids. When supplied, auto-expand is off and internal state is unused. |
| `ariaLabel`           | input  | `string`                         | `'Navigation'`  | Label of the `<nav>` landmark.                                                                    |
| `density`             | input  | `'comfortable' \| 'compact'`     | `'comfortable'` | Row padding.                                                                                      |
| `collapseSingleChild` | input  | `boolean`                        | `false`         | A top-level group with exactly one leaf child renders as a direct link (with the group's icon).   |
| `selected`            | output | `NavTreeNode`                    |                 | A link was followed or an action node pressed. Never fires for disabled nodes.                    |
| `expandedChange`      | output | `string[]`                       |                 | Full open set after each toggle, in both controlled and internal mode.                            |

Expansion: without `expanded`, the tree keeps its own state (ancestors of `activeId` open until the user toggles them). With `expanded`, bind `[expanded]` and `(expandedChange)` yourself; the tree only shows what you pass.

### Node model

```ts
interface NavTreeNode {
  id: string; // unique across the whole tree
  label: string;
  icon?: string; // decorative glyph, aria-hidden
  href?: string | unknown[]; // router link
  queryParams?: Record<string, string>;
  children?: NavTreeNode[];
  badge?: NavTreeBadge;
  disabled?: boolean;
  muted?: boolean; // still a link, but dimmed and aria-disabled
  hint?: string; // short text beside the label
  description?: string; // tooltip (title)
}
interface NavTreeBadge {
  text: string; // visible, e.g. '3', '99+', '!'
  label: string; // accessible name
  tone?: 'default' | 'attention' | 'unavailable';
}
```

Pure helpers `findAncestorIds`, `flattenVisible` and `hasChildren` are exported too.

### Behaviour

- A node with children is a disclosure button with `aria-expanded` and `aria-controls`. ArrowRight expands, ArrowLeft collapses; Tab order is native.
- A node with `href` is a router link. A node with neither `href` nor children is an action-only button that emits `selected`.
- Disabled nodes render as a non-link element with `aria-disabled="true"`, show their `hint`, and do not emit `selected`. A `hint` is also shown on enabled nodes, which are then not dimmed.
- `muted` nodes stay links (and emit `selected`) but are dimmed and carry `aria-disabled="true"`; use it for a link that leads somewhere other than its label implies.
- Badges are `role="img"` with `aria-label` from `badge.label`. `default` is filled `--primary`, `attention` is filled `--danger`, `unavailable` is outlined.

### Styling

Colour comes only from the theme: `--foreground`, `--surface`, `--primary`, `--danger`, `--on-primary` (falling back to `--primary-foreground`). Personality tokens read: `--font-body`, `--type-body`, `--type-small`, `--line-height`, `--letter-spacing`, `--personality-input-radius` (then `--border-radius-sm`), `--personality-label-*`, `--touch-target`, `--focus-ring-color`, `--glow-focus`; via the `p.` mixins `body-text`, `small-text`, `label-type`, `keyboard-focus-ring`, `touch-target`.

Host overrides (set on `otui-nav-tree`):

| Property                        | Purpose                |
| ------------------------------- | ---------------------- |
| `--nav-tree-indent`             | Indent added per depth |
| `--nav-tree-gap`                | Gap between rows       |
| `--nav-tree-row-padding-y`/`-x` | Row padding            |
| `--nav-tree-hover-background`   | Row hover fill         |
| `--nav-tree-active-background`  | Active row fill        |

### Accessibility

Rows are real links and buttons, so focus order and activation are native. Focus uses a visible `:focus-visible` ring. Icons are hidden from assistive tech; badge meaning is carried by `aria-label`, not colour alone. The chevron transition is removed under `prefers-reduced-motion`.

### Adopting it

```ts
readonly nodes = computed<NavTreeNode[]>(() =>
  this.groups().map((group) => ({
    id: group.id,
    label: group.label,
    icon: group.icon,
    children: group.leaves.map((leaf) => {
      const badge = this.badges()[leaf.countSource ?? ''];
      const needsPick = !!leaf.needsTown && !this.townId();
      return {
        id: leaf.path,
        label: leaf.label,
        icon: leaf.icon,
        href: resolveLeafPath(leaf, this.townId()) ?? '/dashboard/towns',
        badge: badge && {
          text: badge.kind === 'unavailable' ? '!' : String(badge.count),
          label: badge.label,
          tone: badge.kind === 'unavailable' ? 'unavailable' : 'default',
        },
        disabled: needsPick,
        hint: needsPick ? 'Pick a town first' : undefined,
      };
    }),
  }))
);
```

```html
<otui-nav-tree [nodes]="nodes()" [activeId]="activePath()" ariaLabel="Owner console" [collapseSingleChild]="true" (selected)="onSelected($event)" />
```

## Nx Commands

```bash
pnpm exec nx build navigation-ui
pnpm exec nx test navigation-ui
```
