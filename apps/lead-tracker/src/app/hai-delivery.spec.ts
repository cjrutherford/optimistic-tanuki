import { createServer, AddressInfo } from 'node:net';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  EmailPluginRegistry,
  EmailService,
  SmtpEmailProvider,
} from '@optimistic-tanuki/email';
import {
  Lead,
  LeadFlag,
  LeadTopic,
  LeadTopicLink,
  LeadQualification,
} from '@optimistic-tanuki/models/leads-entities';
import { LeadSource } from '@optimistic-tanuki/models/leads-contracts';
import { LeadsService } from './leads.service';
import { LeadQualificationService } from './lead-qualification.service';
import { LeadNotificationOutbox as Outbox } from './entities/lead-notification-outbox.entity';

// Opt in only with a disposable PostgreSQL instance. Each run owns a new schema.
const testDelivery = process.env.HAI_TEST_PG_PORT ? it : it.skip;
testDelivery(
  'delivers both inquiries, suppresses a timely breach and recovers overdue mail on restart',
  async () => {
    const schema = 'test_' + randomUUID().replace(/-/g, '');
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(process.env.HAI_TEST_PG_PORT),
      username: 'postgres',
      database: 'hai_delivery_test',
      schema,
      entities: [Lead, LeadFlag, LeadTopic, LeadTopicLink, Outbox],
    });
    const inbox: string[] = [];
    let offline = false;
    const smtp = createServer((socket) => {
      socket.on('error', () => socket.destroy());
      if (offline) return socket.end('421 Temporarily unavailable\r\n');
      socket.write('220 localhost\r\n');
      let body: string[] | undefined;
      createInterface({ input: socket }).on('line', (line) => {
        if (body && line !== '.') {
          body.push(line);
          return;
        }
        if (body) {
          inbox.push(body.join('\n'));
          body = undefined;
        }
        if (line === 'DATA') {
          body = [];
          socket.write('354 Send data\r\n');
          return;
        }
        if (line === 'QUIT') {
          socket.end('221 Bye\r\n');
          return;
        }
        socket.write('250 OK\r\n');
      });
    });
    smtp.listen(0, '127.0.0.1');
    await once(smtp, 'listening');
    const registry = new EmailPluginRegistry();
    registry.register(
      new SmtpEmailProvider({
        host: '127.0.0.1',
        port: (smtp.address() as AddressInfo).port,
        defaultFrom: 'sender@example.test',
      })
    );
    const leads = db.getRepository(Lead);
    const rows = db.getRepository(Outbox);
    const analyzeAndSave = jest.fn().mockResolvedValue(null);
    const start = () =>
      new LeadsService(
        leads,
        db.getRepository(LeadFlag),
        db.getRepository(LeadTopic),
        db.getRepository(LeadTopicLink),
        db.getRepository(LeadQualification),
        {
          analyzeAndSave,
        } as unknown as LeadQualificationService,
        new EmailService(registry),
        db
      );
    let service = start();
    try {
      await db.initialize();
      await db.query('CREATE SCHEMA ' + schema);
      await db.synchronize();
      const ctx = {
        appScope: 'hai',
        profileId: 'intake',
        userId: 'public-contact:hai',
      };
      const submit = (contactSubject: string) =>
        service.create(
          {
            name: 'Sample Visitor',
            email: 'visitor@example.test',
            contactSubject,
            contactMessage: 'Synthetic inquiry',
            source: LeadSource.OTHER,
          },
          ctx,
          ['owner@example.test'],
          '0123456789abcdef0123456789abcdef'
        );
      const [a, retry] = await Promise.all([
        submit('Technical support'),
        submit('Technical support'),
      ]);
      expect(retry.id).toBe(a.id);
      expect(await leads.count()).toBe(1);
      expect(await rows.count()).toBe(2);
      expect(inbox[0]).toContain('To: owner@example.test');
      expect(inbox[0]).toContain('New HAI inquiry: Technical support');
      expect(await service.findOne(a.id, ctx.profileId)).toBeNull();
      const reply = await service.sendResponse(
        a.id,
        { subject: 'Support reply', message: 'We can help.' },
        {
          profileId: 'owner',
          userId: 'reviewer',
          appScope: 'owner-console',
          ownerConsoleAccess: true,
        }
      );
      expect(reply.lead?.firstPersonalResponseAt).toBeInstanceOf(Date);
      expect(reply.lead?.notes).toContain('Owner profile: owner');
      expect(inbox[1]).toContain('To: visitor@example.test');
      expect(
        await rows.findOneBy({ leadId: a.id, eventType: 'sla_breach' })
      ).toMatchObject({ status: 'suppressed' });
      offline = true;
      const b = await submit('Private cloud assessment (home)');
      expect(
        await rows.findOneBy({ leadId: b.id, eventType: 'intake' })
      ).toMatchObject({ status: 'pending', attempts: 1 });
      offline = false;
      const past = new Date(Date.now() - 60000);
      await leads.update(b.id, { dueAt: past });
      await rows.update({ leadId: b.id }, { nextAttemptAt: past });
      for (let n = 0; n < 2; n++) {
        service.onModuleDestroy();
        service = start();
        await service.onModuleInit();
      }
      expect(inbox).toHaveLength(4);
      expect(
        inbox.filter((m) =>
          m.includes('New HAI inquiry: Private cloud assessment')
        )
      ).toHaveLength(1);
      expect(
        inbox.filter((m) =>
          m.includes('HAI response SLA missed: Private cloud assessment')
        )
      ).toHaveLength(1);
      expect(await rows.countBy({ status: 'pending' })).toBe(0);
      analyzeAndSave.mockClear();
      const portfolio = (scope = 'christopherrutherford-net') =>
        service.create(
          {
            name: 'Portfolio visitor',
            email: 'consulting@example.test',
            source: LeadSource.OTHER,
            contactSubject: 'Consulting',
            contactMessage: 'Please review this workflow.',
          },
          {
            appScope: scope,
            profileId: 'public-intake:' + scope,
            userId: 'public-contact:' + scope,
          },
          [
            scope === 'digital-homestead'
              ? 'grange@example.test'
              : 'portfolio@example.test',
          ],
          '0123456789abcdef0123456789abcdef'
        );
      offline = true;
      const inquiry = await portfolio();
      expect(inquiry.dueAt).toBeNull();
      expect((await portfolio()).id).toBe(inquiry.id);
      expect(await rows.countBy({ leadId: inquiry.id })).toBe(1);
      expect(await service.findOne(inquiry.id, 'other')).toBeNull();
      expect(await service.findOne(inquiry.id, 'owner', true)).toBeNull();
      expect(analyzeAndSave).not.toHaveBeenCalled();
      await rows.update({ leadId: inquiry.id }, { nextAttemptAt: past });
      offline = false;
      service.onModuleDestroy();
      service = start();
      await service.onModuleInit();
      expect(inbox).toHaveLength(5);
      expect(inbox[4]).toContain('To: portfolio@example.test');
      expect(inbox[4]).toContain('Portfolio inquiry: Consulting');
      expect(inbox[4]).toContain('consulting@example.test');
      expect(inbox[4]).toContain('Reply-To: consulting@example.test');
      // Undo quoted-printable soft breaks inserted by the SMTP provider.
      expect(inbox[4].replace(/=\n/g, '')).toContain(
        'Please review this workflow.'
      );
      expect(await rows.countBy({ text: '', html: '', subject: '' })).toBe(5);
      const grange = await portfolio('digital-homestead');
      expect(grange.id).not.toBe(inquiry.id);
      expect((await portfolio('digital-homestead')).id).toBe(grange.id);
      expect(inbox).toHaveLength(6);
      expect(inbox[5]).toContain('To: grange@example.test');
      expect(inbox[5]).toContain('Digital Grange inquiry: Consulting');
      expect(inbox[5]).toContain('Reply-To: consulting@example.test');
    } finally {
      service.onModuleDestroy();
      smtp.close();
      if (db.isInitialized) await db.destroy();
    }
  },
  30000
);
