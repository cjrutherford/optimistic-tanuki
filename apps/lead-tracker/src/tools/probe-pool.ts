import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import assert from 'node:assert/strict';
import loadDatabase from '../app/loadDatabase';
import loadConfig from '../config';

// Run only against a disposable loopback database. No application rows are changed.
async function main() {
  const config = loadConfig();
  assert.equal(config.database.host, '127.0.0.1');
  assert.equal(process.env.OC_DISPOSABLE_DB, 'true');
  const options = loadDatabase(new ConfigService(config));
  const db = await new DataSource({
    ...options,
    migrationsRun: false,
    synchronize: false,
    poolSize: 2,
  }).initialize();
  const runners = [db.createQueryRunner(), db.createQueryRunner()];
  try {
    for (const runner of runners) await runner.connect();
    const started = Date.now();
    await assert.rejects(db.query('SELECT 1'), /timeout|timed out/i);
    const elapsed = Date.now() - started;
    assert(elapsed >= 3500 && elapsed < 6500);
    await runners[0].release();
    assert.equal((await db.query('SELECT 1 AS ok'))[0].ok, 1);
    console.log(
      `Pool exhausted with two held connections. Rejected after ${elapsed}ms and recovered after release.`
    );
  } finally {
    for (const runner of runners)
      if (!runner.isReleased) await runner.release();
    await db.destroy();
  }
}
main().catch((error) => {
  console.error('Pool probe failed', error.name, error.code);
  process.exitCode = 1;
});
