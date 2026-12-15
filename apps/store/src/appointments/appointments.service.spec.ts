import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AvailabilityOverrideMode } from '@optimistic-tanuki/models';
import { AppointmentsService } from './appointments.service';
import { AppointmentEntity } from './entities/appointment.entity';
import { InvoiceEntity } from './entities/invoice.entity';
import { AvailabilityEntity } from './entities/availability.entity';
import { AvailabilityOverrideEntity } from './entities/availability-override.entity';

/** The slice of a TypeORM query builder the count methods use. */
interface CountQueryDouble {
  where: jest.Mock;
  orderBy: jest.Mock;
  getCount: jest.Mock;
  getOne: jest.Mock;
}

const countQuery = (total: number, oldest: Date | null): CountQueryDouble => {
  const query: CountQueryDouble = {
    where: jest.fn(),
    orderBy: jest.fn(),
    getCount: jest.fn().mockResolvedValue(total),
    getOne: jest.fn().mockResolvedValue(oldest ? { createdAt: oldest } : null),
  };
  query.where.mockReturnValue(query);
  query.orderBy.mockReturnValue(query);
  return query;
};

describe('AppointmentsService', () => {
  let appointmentRepository: jest.Mocked<Repository<AppointmentEntity>>;
  let invoiceRepository: jest.Mocked<Repository<InvoiceEntity>>;
  let availabilityRepository: jest.Mocked<Repository<AvailabilityEntity>>;
  let availabilityOverrideRepository: jest.Mocked<
    Repository<AvailabilityOverrideEntity>
  >;
  let service: AppointmentsService;

  beforeEach(() => {
    appointmentRepository = {
      create: jest.fn((payload) => payload as AppointmentEntity),
      save: jest.fn(
        async (payload) =>
          ({ id: 'booking-1', ...payload } as AppointmentEntity)
      ),
      find: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as unknown as jest.Mocked<Repository<AppointmentEntity>>;
    invoiceRepository = {
      create: jest.fn((payload) => payload as InvoiceEntity),
      save: jest.fn(
        async (payload) => ({ id: 'invoice-1', ...payload } as InvoiceEntity)
      ),
    } as unknown as jest.Mocked<Repository<InvoiceEntity>>;
    availabilityRepository = {
      find: jest.fn(),
    } as unknown as jest.Mocked<Repository<AvailabilityEntity>>;
    availabilityOverrideRepository = {
      find: jest.fn(),
    } as unknown as jest.Mocked<Repository<AvailabilityOverrideEntity>>;

    Object.assign(appointmentRepository, {
      manager: {
        transaction: (
          _isolation: string,
          work: (manager: unknown) => unknown
        ) =>
          work({
            query: jest.fn(),
            getRepository: (entity: unknown) =>
              entity === AppointmentEntity
                ? appointmentRepository
                : entity === AvailabilityEntity
                ? availabilityRepository
                : availabilityOverrideRepository,
          }),
      },
    });
    service = new AppointmentsService(
      appointmentRepository,
      invoiceRepository,
      availabilityRepository,
      availabilityOverrideRepository
    );
  });

  it('creates a pending appointment when the requested window matches recurring availability', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        dayOfWeek: 0,
        startTime: '14:00:00',
        endTime: '16:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockResolvedValue([]);

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        title: 'Consultation',
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:00:00-04:00'),
      })
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'booking-1',
        status: 'pending',
      })
    );
  });

  it('rejects booking windows that fall outside published recurring availability', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        dayOfWeek: 0,
        startTime: '09:00:00',
        endTime: '10:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockResolvedValue([]);

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        title: 'Consultation',
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:00:00-04:00'),
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects booking windows blocked by date-specific overrides', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([
      {
        id: 'override-1',
        mode: AvailabilityOverrideMode.BLOCKED,
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:30:00-04:00'),
        isActive: true,
      },
    ] as AvailabilityOverrideEntity[]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        dayOfWeek: 0,
        startTime: '09:00:00',
        endTime: '17:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockResolvedValue([]);

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        title: 'Consultation',
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:00:00-04:00'),
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects booking windows that overlap an existing appointment', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        dayOfWeek: 0,
        startTime: '09:00:00',
        endTime: '17:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockResolvedValue([
      {
        id: 'booking-existing',
        userId: 'client-2',
        startTime: new Date('2026-05-10T14:30:00-04:00'),
        endTime: new Date('2026-05-10T15:30:00-04:00'),
        status: 'approved',
      },
    ] as AppointmentEntity[]);

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        title: 'Consultation',
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:00:00-04:00'),
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('ignores availability and appointment records owned by a different business owner', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        ownerId: 'owner-user-handyman',
        dayOfWeek: 0,
        startTime: '09:00:00',
        endTime: '17:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockImplementation(async (query?: any) => {
      const appointments = [
        {
          id: 'booking-other-owner',
          ownerId: 'owner-user-consulting',
          userId: 'client-2',
          productId: null,
          resourceId: null,
          title: 'Other owner booking',
          description: null,
          startTime: new Date('2026-05-10T14:30:00-04:00'),
          endTime: new Date('2026-05-10T15:30:00-04:00'),
          status: 'approved',
          isFreeConsultation: true,
          hourlyRate: null,
          totalCost: null,
          notes: null,
          denialReason: null,
          createdAt: new Date('2026-05-01T00:00:00.000Z'),
          updatedAt: new Date('2026-05-01T00:00:00.000Z'),
        },
      ] as AppointmentEntity[];

      const ownerId = query?.where?.ownerId;
      return appointments.filter(
        (appointment) => appointment.ownerId === ownerId
      );
    });

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        ownerId: 'owner-user-handyman' as never,
        title: 'Consultation',
        startTime: new Date('2026-05-10T14:00:00-04:00'),
        endTime: new Date('2026-05-10T15:00:00-04:00'),
      } as any)
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'booking-1',
        status: 'pending',
      })
    );
  });

  it('matches published availability using the configured business timezone instead of the container timezone', async () => {
    availabilityOverrideRepository.find.mockResolvedValue([]);
    availabilityRepository.find.mockResolvedValue([
      {
        id: 'availability-1',
        ownerId: 'owner-user-consulting',
        dayOfWeek: 0,
        startTime: '09:00:00',
        endTime: '17:00:00',
        hourlyRate: 120,
        isActive: true,
      },
    ] as AvailabilityEntity[]);
    appointmentRepository.find.mockResolvedValue([]);

    await expect(
      service.create({
        userId: '3b5ef633-4f76-48a5-b2d1-0c82b4dbd65e',
        ownerId: 'owner-user-consulting' as never,
        title: 'Afternoon consultation',
        startTime: new Date('2026-06-28T17:00:00.000Z'),
        endTime: new Date('2026-06-28T18:00:00.000Z'),
      } as any)
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'booking-1',
        status: 'pending',
      })
    );
  });

  describe('ownership enforcement', () => {
    it('rejects approving a booking owned by a different owner', async () => {
      appointmentRepository.findOne.mockResolvedValue({
        id: 'booking-1',
        ownerId: 'owner-1',
        startTime: new Date('2026-05-10T14:00:00Z'),
        endTime: new Date('2026-05-10T15:00:00Z'),
        isFreeConsultation: false,
      } as AppointmentEntity);

      await expect(
        service.approve('booking-1', { notes: 'ok' } as never, 'attacker-owner')
      ).rejects.toThrow(ForbiddenException);

      expect(appointmentRepository.update).not.toHaveBeenCalled();
    });

    it('rejects completing a booking owned by a different owner', async () => {
      appointmentRepository.findOne.mockResolvedValue({
        id: 'booking-1',
        ownerId: 'owner-1',
      } as AppointmentEntity);

      await expect(
        service.complete('booking-1', 'attacker-owner')
      ).rejects.toThrow(ForbiddenException);

      expect(appointmentRepository.update).not.toHaveBeenCalled();
    });

    it('allows completing a booking without a requester owner id (internal/trusted callers)', async () => {
      appointmentRepository.findOne.mockResolvedValue({
        id: 'booking-1',
        ownerId: 'owner-1',
      } as AppointmentEntity);

      await service.complete('booking-1');

      expect(appointmentRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'booking-1', status: expect.anything() }),
        {
          status: 'completed',
        }
      );
    });

    it('rejects generating an invoice for a booking owned by a different owner', async () => {
      appointmentRepository.findOne.mockResolvedValue({
        id: 'booking-1',
        ownerId: 'owner-1',
        status: 'completed',
        isFreeConsultation: false,
        totalCost: 150,
      } as AppointmentEntity);

      await expect(
        service.generateInvoice('booking-1', 'attacker-owner')
      ).rejects.toThrow(ForbiddenException);

      expect(invoiceRepository.save).not.toHaveBeenCalled();
    });

    it('allows the recorded owner to generate an invoice for their own completed booking', async () => {
      appointmentRepository.findOne.mockResolvedValue({
        id: 'booking-1',
        ownerId: 'owner-1',
        userId: 'client-1',
        status: 'completed',
        isFreeConsultation: false,
        totalCost: 150,
      } as AppointmentEntity);

      await expect(
        service.generateInvoice('booking-1', 'owner-1')
      ).resolves.toEqual(
        expect.objectContaining({ id: 'invoice-1', amount: 150 })
      );
    });
  });

  describe('countPending', () => {
    it('counts pending appointments in the database and reports the oldest', async () => {
      const query = countQuery(125, new Date('2026-02-01T00:00:00Z'));
      (appointmentRepository.createQueryBuilder as jest.Mock) = jest
        .fn()
        .mockReturnValue(query);

      await expect(service.countPending()).resolves.toEqual({
        total: 125,
        oldest: '2026-02-01T00:00:00.000Z',
      });
      expect(query.where).toHaveBeenCalledWith(
        'LOWER(appointment.status) IN (:...waiting)',
        { waiting: ['pending', 'requested', 'awaiting_approval'] }
      );
      expect(appointmentRepository.find).not.toHaveBeenCalled();
    });
  });
});
