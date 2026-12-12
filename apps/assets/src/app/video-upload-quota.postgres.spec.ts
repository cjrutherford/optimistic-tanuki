import { DataSource, EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  checkVideoUploadQuota,
  VIDEO_UPLOAD_LIMIT,
} from './video-upload-quota';

const port = process.env['SIGNAL_QUOTA_TEST_PORT'];
(port ? it : it.skip)(
  'serializes concurrent reservations and charges only retained creator uploads',
  async () => {
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(port),
      username: 'quota_test',
      database: 'quota_test',
      password: process.env['SIGNAL_QUOTA_TEST_PASSWORD'],
    });
    const schema = 'quota_' + randomUUID().replace(/-/g, '');
    await db.initialize();
    try {
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(
        `CREATE TABLE "${schema}".asset_entity ("profileId" text, "audienceRestrictions" jsonb, "lifecycleState" text)`
      );
      const insert = (
        m: EntityManager,
        profile: string,
        binding: object,
        state = 'active'
      ) =>
        m.query(`INSERT INTO "${schema}".asset_entity VALUES ($1,$2,$3)`, [
          profile,
          JSON.stringify([binding]),
          state,
        ]);
      const reserve = (profile: string, uploadBytes: number) =>
        db.transaction('READ COMMITTED', async (m) => {
          await m.query(`SET LOCAL search_path TO "${schema}"`);
          await checkVideoUploadQuota(m, profile, uploadBytes);
          await insert(
            m,
            profile,
            { type: 'video', uploadBytes },
            'pending-upload'
          );
        });
      await insert(db.manager, 'a', { type: 'video' }, 'pending-delete');
      await insert(db.manager, 'a', { type: 'video', videoId: randomUUID() });
      await insert(db.manager, 'a', { type: 'owner' });
      await insert(db.manager, 'a', {
        type: 'video',
        uploadBytes: VIDEO_UPLOAD_LIMIT - 25 * 1024 * 1024 - 7,
      });
      const results = await Promise.allSettled([
        reserve('a', 7),
        reserve('a', 7),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      await expect(reserve('a', 1)).rejects.toThrow(
        'Signal House upload storage limit reached'
      );
      await reserve('b', 1);
      await db.query(
        `DELETE FROM "${schema}".asset_entity WHERE "lifecycleState"='pending-delete'`
      );
      await reserve('a', 25 * 1024 * 1024);
    } finally {
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.destroy();
    }
  },
  20000
);
