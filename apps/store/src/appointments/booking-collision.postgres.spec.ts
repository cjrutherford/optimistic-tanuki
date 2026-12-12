import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AppointmentsService } from './appointments.service';
import { AppointmentEntity } from './entities/appointment.entity';
import { InvoiceEntity } from './entities/invoice.entity';
import { AvailabilityEntity } from './entities/availability.entity';
import { AvailabilityOverrideEntity } from './entities/availability-override.entity';
import { AvailabilityOverrideMode } from '@optimistic-tanuki/models';

const port = process.env['BUSINESS_TEST_PG_PORT'];
(port ? it : it.skip)(
  'admits one overlapping request per owner across concurrent Store sessions',
  async () => {
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(port),
      username: 'postgres',
      database: 'ot_store',
      password: process.env['BUSINESS_TEST_PG_PASSWORD'],
      entities: [__dirname + '/../*/entities/*.entity.ts'],
    });
    await db.initialize();
    const appointments = db.getRepository(AppointmentEntity);
    const overrides = db.getRepository(AvailabilityOverrideEntity);
    const owners = [randomUUID(), randomUUID()];
    const startTime = new Date('2032-03-03T15:00:00Z'),
      endTime = new Date('2032-03-03T16:00:00Z');
    const book = (ownerId: string, start = startTime, end = endTime) =>
      new AppointmentsService(
        appointments,
        db.getRepository(InvoiceEntity),
        db.getRepository(AvailabilityEntity),
        overrides
      ).create({
        ownerId,
        userId: randomUUID(),
        title: 'Collision test',
        startTime: start,
        endTime: end,
      });
    try {
      for (const ownerId of owners)
        await overrides.save({
          ownerId,
          startTime,
          endTime: new Date('2032-03-03T17:00:00Z'),
          isActive: true,
          mode: AvailabilityOverrideMode.AVAILABLE,
        });
      const results = await Promise.allSettled([
        book(owners[0]),
        book(owners[0]),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await appointments.countBy({ ownerId: owners[0] })).toBe(1);
      await expect(book(owners[0])).rejects.toThrow('no longer available');
      await expect(
        book(owners[0], new Date('2032-03-03T14:30:00Z'))
      ).rejects.toThrow('outside');
      await book(owners[1]);
      await book(owners[0], endTime, new Date('2032-03-03T17:00:00Z'));
    } finally {
      for (const ownerId of owners) {
        await appointments.delete({ ownerId });
        await overrides.delete({ ownerId });
      }
      await db.destroy();
    }
  },
  30000
);
