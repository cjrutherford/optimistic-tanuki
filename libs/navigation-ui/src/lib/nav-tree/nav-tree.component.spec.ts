import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NavTreeComponent } from './nav-tree.component';
import { NavTreeNode } from './nav-tree.model';

interface Harness {
  fixture: ComponentFixture<NavTreeComponent>;
  el: HTMLElement;
}

const nodes: NavTreeNode[] = [
  {
    id: 'ops',
    label: 'Operations',
    icon: 'O',
    children: [
      { id: 'towns', label: 'Towns', href: '/towns', icon: 'T' },
      {
        id: 'queues',
        label: 'Queues',
        href: '/queues',
        badge: { text: '3', label: '3 waiting', tone: 'attention' },
      },
      {
        id: 'deep',
        label: 'Deep',
        children: [{ id: 'deeper', label: 'Deeper', href: '/deeper' }],
      },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    children: [
      {
        id: 'pick',
        label: 'Town page',
        href: '/pick',
        disabled: true,
        hint: 'Pick a town',
      },
      {
        id: 'muted',
        label: 'Muted page',
        href: '/picker',
        muted: true,
        hint: 'Pick one',
      },
      {
        id: 'status',
        label: 'Status',
        href: '/status',
        badge: { text: '!', label: 'Status unavailable', tone: 'unavailable' },
      },
    ],
  },
  {
    id: 'solo',
    label: 'Solo',
    icon: 'S',
    children: [{ id: 'solo-leaf', label: 'Only page', href: '/only' }],
  },
];

function setup(inputs: Record<string, unknown> = {}): Harness {
  const fixture = TestBed.createComponent(NavTreeComponent);
  fixture.componentRef.setInput('nodes', nodes);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const toggles = (el: HTMLElement) =>
  Array.from(el.querySelectorAll<HTMLButtonElement>('.nav-tree__toggle'));
const byText = (el: HTMLElement, selector: string, text: string) =>
  Array.from(el.querySelectorAll<HTMLElement>(selector)).find((n) =>
    n.textContent?.includes(text)
  );

describe('NavTreeComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NavTreeComponent],
      providers: [provideRouter([])],
    })
  );

  it('renders groups collapsed with aria-expanded and aria-controls', () => {
    const { el } = setup();
    const [ops] = toggles(el);
    expect(ops.getAttribute('aria-expanded')).toBe('false');
    expect(ops.getAttribute('aria-controls')).toMatch(/^nav-tree-\d+-ops$/);
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Navigation'
    );
  });

  it('applies ariaLabel and density', () => {
    const { el } = setup({ ariaLabel: 'Owner console', density: 'compact' });
    const nav = el.querySelector('nav') as HTMLElement;
    expect(nav.getAttribute('aria-label')).toBe('Owner console');
    expect(nav.dataset['density']).toBe('compact');
  });

  it('toggles a group and links the panel id', () => {
    const { fixture, el } = setup();
    const [ops] = toggles(el);
    ops.click();
    fixture.detectChanges();
    expect(ops.getAttribute('aria-expanded')).toBe('true');
    const panel = el.querySelector(`#${ops.getAttribute('aria-controls')}`);
    expect(panel?.querySelectorAll('a').length).toBe(2);
    ops.click();
    fixture.detectChanges();
    expect(ops.getAttribute('aria-expanded')).toBe('false');
  });

  it('auto-expands every ancestor of the active node and marks it current', () => {
    const { el } = setup({ activeId: 'deeper' });
    const current = el.querySelector('[aria-current="page"]');
    expect(current?.textContent).toContain('Deeper');
    expect(toggles(el).map((t) => t.getAttribute('aria-expanded'))).toEqual([
      'true',
      'true',
      'false',
      'false',
    ]);
  });

  it('lets the user collapse an auto-expanded ancestor', () => {
    const { fixture, el } = setup({ activeId: 'towns' });
    toggles(el)[0].click();
    fixture.detectChanges();
    expect(toggles(el)[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('indents by depth through a custom property', () => {
    const { el } = setup({ activeId: 'deeper' });
    const li = byText(el, 'a', 'Deeper')?.closest('li') as HTMLElement;
    expect(li.style.getPropertyValue('--nav-tree-depth')).toBe('2');
  });

  it('is controlled when expanded is provided and reports changes', () => {
    const { fixture, el } = setup({
      expanded: ['settings'],
      activeId: 'towns',
    });
    const changes: string[][] = [];
    fixture.componentInstance.expandedChange.subscribe((v) => changes.push(v));
    expect(toggles(el).map((t) => t.getAttribute('aria-expanded'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    toggles(el)[0].click();
    fixture.detectChanges();
    expect(changes).toEqual([['settings', 'ops']]);
    // parent has not updated the input, so nothing moved
    expect(toggles(el)[0].getAttribute('aria-expanded')).toBe('false');
    fixture.componentRef.setInput('expanded', ['ops']);
    fixture.detectChanges();
    expect(toggles(el)[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('renders disabled nodes without a link, with hint, and does not emit', () => {
    const { fixture, el } = setup({ expanded: ['settings'] });
    const selected: NavTreeNode[] = [];
    fixture.componentInstance.selected.subscribe((n) => selected.push(n));
    const row = byText(el, '.nav-tree__row', 'Town page') as HTMLElement;
    expect(row.tagName).toBe('SPAN');
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(row.getAttribute('href')).toBeNull();
    expect(row.querySelector('.nav-tree__hint')?.textContent).toBe(
      'Pick a town'
    );
    row.click();
    expect(selected).toEqual([]);
  });

  it('keeps muted nodes as dimmed, aria-disabled links that still emit', () => {
    const { fixture, el } = setup({ expanded: ['settings'] });
    const selected: NavTreeNode[] = [];
    fixture.componentInstance.selected.subscribe((n) => selected.push(n));
    const row = byText(el, '.nav-tree__row', 'Muted page') as HTMLElement;
    expect(row.tagName).toBe('A');
    expect(row.getAttribute('href')).toBe('/picker');
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(row.classList).toContain('nav-tree__row--muted');
    expect(row.querySelector('.nav-tree__hint')?.textContent).toBe('Pick one');
    row.click();
    expect(selected.map((n) => n.id)).toEqual(['muted']);
    const plain = byText(el, '.nav-tree__row', 'Status') as HTMLElement;
    expect(plain.getAttribute('aria-disabled')).toBeNull();
  });

  it('renders badge tones with accessible labels', () => {
    const { el } = setup({ expanded: ['ops', 'settings'] });
    const attention = el.querySelector(
      '.nav-tree__badge--attention'
    ) as HTMLElement;
    expect(attention.getAttribute('aria-label')).toBe('3 waiting');
    expect(attention.getAttribute('role')).toBe('img');
    expect(attention.textContent).toBe('3');
    const unavailable = el.querySelector(
      '.nav-tree__badge--unavailable'
    ) as HTMLElement;
    expect(unavailable.getAttribute('aria-label')).toBe('Status unavailable');
  });

  it('expands with ArrowRight and collapses with ArrowLeft', () => {
    const { fixture, el } = setup();
    const [ops] = toggles(el);
    ops.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(ops.getAttribute('aria-expanded')).toBe('true');
    ops.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(ops.getAttribute('aria-expanded')).toBe('true');
    ops.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(ops.getAttribute('aria-expanded')).toBe('false');
  });

  it('emits selected with the node when a link is followed', () => {
    const { fixture, el } = setup({ expanded: ['ops'] });
    const selected: NavTreeNode[] = [];
    fixture.componentInstance.selected.subscribe((n) => selected.push(n));
    const link = byText(el, 'a', 'Towns') as HTMLAnchorElement;
    link.addEventListener('click', (e) => e.preventDefault());
    link.click();
    expect(selected.map((n) => n.id)).toEqual(['towns']);
  });

  it('renders a single-leaf top-level group as a direct link only when asked', () => {
    const off = setup();
    expect(byText(off.el, '.nav-tree__toggle', 'Solo')).toBeDefined();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [NavTreeComponent],
      providers: [provideRouter([])],
    });
    const on = setup({ collapseSingleChild: true, activeId: 'solo-leaf' });
    const link = byText(on.el, 'a', 'Only page') as HTMLAnchorElement;
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.querySelector('.nav-tree__icon')?.textContent).toBe('S');
    expect(byText(on.el, '.nav-tree__toggle', 'Solo')).toBeUndefined();
  });
});
