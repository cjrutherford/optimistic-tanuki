import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import {
  applicationConfig,
  moduleMetadata,
  type Meta,
  type StoryObj,
} from '@storybook/angular';
import { NavTreeComponent } from './nav-tree.component';
import { NavTreeNode } from './nav-tree.model';

const ownerNodes: NavTreeNode[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: '⌂',
    children: [{ id: 'dashboard', label: 'Dashboard', href: '/dashboard' }],
  },
  {
    id: 'towns',
    label: 'Towns',
    icon: '⌘',
    children: [
      { id: 'towns-list', label: 'All towns', href: '/towns' },
      {
        id: 'towns-moderation',
        label: 'Moderation',
        href: '/towns/moderation',
        badge: { text: '4', label: '4 items waiting', tone: 'attention' },
      },
      {
        id: 'towns-feed',
        label: 'Daylight feed',
        href: '/towns/feed',
        disabled: true,
        hint: 'Pick a town',
      },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    icon: '⚙',
    children: [
      { id: 'health', label: 'Release health', href: '/health' },
      {
        id: 'jobs',
        label: 'Jobs',
        href: '/jobs',
        badge: {
          text: '!',
          label: 'Job status unavailable',
          tone: 'unavailable',
        },
      },
    ],
  },
];

const deepNodes: NavTreeNode[] = [
  {
    id: 'l1',
    label: 'Level 1',
    children: [
      {
        id: 'l2',
        label: 'Level 2',
        children: [
          {
            id: 'l3',
            label: 'Level 3',
            children: [{ id: 'l4', label: 'Level 4 page', href: '/l4' }],
          },
          { id: 'l2b', label: 'Level 2 page', href: '/l2b' },
        ],
      },
    ],
  },
];

@Component({
  selector: 'otui-nav-tree-controlled-story',
  standalone: true,
  imports: [NavTreeComponent],
  template: `
    <button type="button" (click)="open = ['towns', 'platform']">
      Open all
    </button>
    <button type="button" (click)="open = []">Close all</button>
    <otui-nav-tree
      [nodes]="nodes"
      [expanded]="open"
      (expandedChange)="open = $event"
      ariaLabel="Controlled"
    />
    <p>Open: {{ open.join(', ') || 'none' }}</p>
  `,
})
class ControlledStoryComponent {
  nodes = ownerNodes;
  open: readonly string[] = ['towns'];
}

const meta: Meta<NavTreeComponent> = {
  component: NavTreeComponent,
  title: 'Navigation/Nav tree',
  tags: ['autodocs'],
  decorators: [
    applicationConfig({ providers: [provideRouter([])] }),
    moduleMetadata({ imports: [ControlledStoryComponent] }),
  ],
  args: {
    nodes: ownerNodes,
    activeId: 'towns-list',
    ariaLabel: 'Owner console',
    density: 'comfortable',
    collapseSingleChild: true,
  },
};
export default meta;
type Story = StoryObj<NavTreeComponent>;

export const Default: Story = {};
export const DeepNesting: Story = {
  args: { nodes: deepNodes, activeId: 'l4', collapseSingleChild: false },
};
export const BadgesAndDisabled: Story = {
  args: { activeId: null, expanded: ['towns', 'platform'] },
};
export const Compact: Story = { args: { density: 'compact' } };
export const ControlledExpansion: Story = {
  render: () => ({ template: `<otui-nav-tree-controlled-story />` }),
};
