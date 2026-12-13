// Anonymous course reader. No authentication, database, submissions or code execution.
process.env.TS_NODE_PROJECT = 'apps/learning-service/tsconfig.app.json';
require('ts-node/register/transpile-only');
require('tsconfig-paths/register');
const express = require('express');
const path = require('node:path');
const {
  AppService,
} = require('../../apps/learning-service/src/app/app.service');
process.env.LEARNING_CONTENT_ROOT = path.resolve(
  'apps/learning-service/src/assets/content'
);

function coursePreview(tracks) {
  const lessons = new AppService(
    { listPrograms: async () => tracks, getOwnership: async () => undefined },
    {}
  );
  const app = express();
  const root = path.resolve('dist/apps/learning/browser');
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.static(root, { cacheControl: false }));
  app.get('/api/learning/programs', async (_req, res) =>
    res.json(await lessons.listCatalog({}))
  );
  app.get('/api/learning/subjects', async (_req, res) =>
    res.json(await lessons.listSubjects({}))
  );
  app.get('/api/learning/offerings/:id', async (req, res) => {
    try {
      res.json(await lessons.getOfferingDetail(req.params.id, {}));
    } catch {
      res.sendStatus(404);
    }
  });
  app.get('/api/learning/challenges', async (req, res) =>
    res.json(await lessons.listChallenges({ trackId: req.query.trackId }))
  );
  app.get('/api/learning/me/enrolments', (_req, res) => res.json([]));
  app.get('/api/learning/me/author', (_req, res) =>
    res.json({ isCourseDesigner: false })
  );
  app.get('/api/learning/programs/:track/lessons/:lesson', async (req, res) => {
    try {
      res.json(
        await lessons.getLesson(
          req.params.track,
          req.params.lesson,
          {},
          req.query.offeringId,
          req.query.moduleId
        )
      );
    } catch {
      res.sendStatus(404);
    }
  });
  app.get('/api/learning/me', (_req, res) => res.json(null));
  app.get('/api/learning/me/progress', (_req, res) => res.json([]));
  app.get('/api/learning/dashboard', (_req, res) => res.json([]));
  app.use((req, res) =>
    req.path.startsWith('/api/')
      ? res.sendStatus(404)
      : res.sendFile(path.join(root, 'index.csr.html'))
  );

  return app;
}
module.exports = { coursePreview };
if (require.main === module) {
  const {
    builtInProgramTracks,
  } = require('@optimistic-tanuki/learning-domain');
  const host = process.argv[2] || '127.0.0.1';
  const port = Number(process.argv[3] || 4317);
  coursePreview(builtInProgramTracks).listen(port, host, () =>
    console.log('Course preview listening on', host, port)
  );
}
