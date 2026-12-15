// Runs only in fresh-platform's disposable Compose project after bootstrap.
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');

module.exports = async function trial({
  docker,
  record,
  origin,
  headers,
  cookies,
  profileId,
}) {
  const sql = (query) =>
    docker([
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'postgres',
      '-d',
      'ot_permissions',
      '-v',
      'ON_ERROR_STOP=1',
      '-Atc',
      query,
    ]).trim();
  const call = (path, method = 'GET', data, signed = true) =>
    fetch(origin + '/api/permissions/' + path, {
      headers: { ...headers, ...(signed ? { cookie: cookies } : {}) },
      method,
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
  const roles = await call(
    'user-roles/' + encodeURIComponent(profileId) + '?appScope=owner-console'
  );
  assert.equal(roles.status, 200);
  const assignments = await roles.json();
  const grants = assignments.flatMap((a) =>
    a.role.permissions.map((p) => p.name)
  );
  for (const name of [
    'contact-leads.read',
    'contact-leads.update',
    'contact-leads.respond',
    'videos.video.update',
    'forum.moderate',
    'content.report.review',
    'store.order.update',
    'store.resource.create',
    'directory.review',
    'security.observability.read',
  ]) {
    assert.ok(grants.includes(name), 'missing bootstrap grant ' + name);
  }
  record('owner_grants_read_through_console_proxy');
  const id = randomUUID();
  // Narrow only this temporary installation before its first guarded write.
  sql(`INSERT INTO app_scope(id,name,description) VALUES ('${id}','s02-trial','before');
    DELETE FROM role_permissions WHERE role_id IN (SELECT "roleId" FROM role_assignment)
    AND permission_id NOT IN (SELECT id FROM permission WHERE name='appscopes.update');`);
  const path = 'app-scope/' + id;
  const body = { id, description: 'after' };
  assert.equal((await call(path, 'PUT', body, false)).status, 401);
  assert.equal((await call(path, 'DELETE')).status, 403);
  assert.equal((await call(path, 'PUT', { id, description: {} })).status, 400);
  const read = () => sql(`SELECT description FROM app_scope WHERE id='${id}'`);
  assert.equal(read(), 'before');
  record('anonymous_denied_delete_denied_invalid_update_unchanged');
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await call(path, 'PUT', body)).status, 200);
    assert.equal(read(), 'after');
  }
  record('limited_operator_update_and_retry_readback');
  const actorHash = createHash('sha256').update(profileId).digest('hex');
  const logs = docker(['logs', '--no-color', 'gateway'])
    .split('\n')
    .filter(
      (l) => l.includes('owner.console.request') && l.includes('app-scope')
    );
  for (const status of [401, 403, 400, 200])
    assert.ok(
      logs.some((l) => l.includes('"statusCode":' + status)),
      'missing audit status ' + status
    );
  assert.ok(
    logs.filter((l) => l.includes('"statusCode":200') && l.includes(actorHash))
      .length >= 2
  );
  assert.ok(
    logs.every(
      (l) => !l.includes(id) && !l.includes(cookies) && !l.includes(profileId)
    )
  );
  record('gateway_operator_audit_outcomes_redacted');
};
