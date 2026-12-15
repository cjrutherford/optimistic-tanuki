import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { Post } from '../entities/post.entity';
import { Blog } from '../entities/blog.entity';
import { Contact } from '../entities/contact.entity';
import { Event } from '../entities/event.entity';
import { BlogComponent } from '../entities/blog-component.entity';
import { PostService } from './post.service';
import { SanitizationService } from './sanitization.service';

// Only an explicitly selected disposable local PostgreSQL test database.
const localTest = process.env.GRANGE_TEST_PG_PORT ? it : it.skip;
localTest(
  'keeps image bytes private, publishes, withdraws and republishes only for the owner',
  async () => {
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(process.env.GRANGE_TEST_PG_PORT),
      username: 'postgres',
      database: 'grange_test',
      entities: [Post, Blog, Contact, Event, BlogComponent],
      synchronize: true,
    });
    await db.initialize();
    try {
      const service = new PostService(
        db.getRepository(Post),
        new SanitizationService(),
        db.getRepository(Blog)
      );
      const scope = {
        ownerId: randomUUID(),
        workspaceId: randomUUID(),
        appScope: 'blogging',
      };
      const image =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const content =
        '<p>Local restore drill</p><img alt="Backup" src="' + image + '">';
      const draft = await service.create({
        title: 'Grange recovery',
        authorId: scope.ownerId,
        workspaceScope: scope,
        content,
        isDraft: true,
      });
      expect(draft.content).toContain(image);
      expect(await service.findPublished(scope)).toHaveLength(0);
      const other = randomUUID();
      expect(
        await service.findOne(draft.id, { ...scope, ownerId: other })
      ).toBeNull();
      expect(await service.findDraftsByAuthor(other, scope)).toHaveLength(0);
      await expect(
        service.update(
          draft.id,
          { id: draft.id, title: 'Changed' },
          other,
          scope
        )
      ).rejects.toThrow();
      await expect(service.publish(draft.id, other, scope)).rejects.toThrow();
      await service.publish(draft.id, scope.ownerId, scope);
      expect((await service.findPublished(scope))[0].content).toContain(image);
      expect(
        await service.findPublished({ ...scope, workspaceId: randomUUID() })
      ).toHaveLength(0);
      await service.update(
        draft.id,
        { id: draft.id, isDraft: true },
        scope.ownerId,
        scope
      );
      expect(await service.findPublished(scope)).toHaveLength(0);
      expect((await service.findOne(draft.id, scope)).publishedAt).toBeNull();
      await service.publish(draft.id, scope.ownerId, scope);
      expect((await service.findPublished(scope))[0].content).toBe(
        draft.content
      );
    } finally {
      await db.destroy();
    }
  },
  30000
);
