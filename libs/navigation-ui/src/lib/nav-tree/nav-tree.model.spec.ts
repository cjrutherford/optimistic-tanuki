import {
  NavTreeNode,
  findAncestorIds,
  flattenVisible,
  hasChildren,
} from './nav-tree.model';

const tree: NavTreeNode[] = [
  { id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }] },
  {
    id: 'b',
    label: 'B',
    children: [
      { id: 'b1', label: 'B1', children: [{ id: 'b1x', label: 'B1x' }] },
    ],
  },
  { id: 'c', label: 'C', children: [] },
];

describe('nav-tree model', () => {
  it('finds ancestors outermost first', () => {
    expect(findAncestorIds(tree, 'b1x')).toEqual(['b', 'b1']);
    expect(findAncestorIds(tree, 'a1')).toEqual(['a']);
  });

  it('returns empty for top-level, unknown or missing ids', () => {
    expect(findAncestorIds(tree, 'a')).toEqual([]);
    expect(findAncestorIds(tree, 'nope')).toEqual([]);
    expect(findAncestorIds(tree, null)).toEqual([]);
  });

  it('flattens only expanded branches with depth', () => {
    const rows = flattenVisible(tree, new Set(['b']));
    expect(rows.map((r) => `${r.depth}:${r.node.id}`)).toEqual([
      '0:a',
      '0:b',
      '1:b1',
      '0:c',
    ]);
  });

  it('treats an empty children array as a leaf', () => {
    expect(hasChildren(tree[2])).toBe(false);
    expect(hasChildren(tree[0])).toBe(true);
  });
});
