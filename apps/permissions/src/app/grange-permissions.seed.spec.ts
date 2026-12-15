export {};
const seed = require('../assets/default-permissions.json');
it('keeps Digital Grange reporting decisions separate from posting', () => {
  const grants = seed.role_permissions.filter(
    (entry: { permissionAppScope: string; permission: string }) =>
      entry.permissionAppScope === 'digital-homestead' &&
      entry.permission.startsWith('forum.')
  );
  const membership = [
    'digital_standard_user',
    'digital_follower',
    'digital_homesteader',
  ];
  for (const role of [...membership, 'digital_grange_moderator']) {
    const names = grants
      .filter((entry: { role: string }) => entry.role === role)
      .map((entry: { permission: string }) => entry.permission)
      .sort();
    expect(names).toEqual(
      (membership.includes(role)
        ? ['forum.post.create', 'forum.thread.create']
        : [
            'forum.moderate',
            'forum.post.create',
            'forum.thread.create',
            'forum.topic.create',
          ]
      ).sort()
    );
  }
});
