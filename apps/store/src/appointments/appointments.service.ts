import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  Not,
  EntityManager,
  IsNull,
  LessThan,
  MoreThan,
  Repository,
} from 'typeorm';
import {
  AvailabilityOverrideMode,
  CreateAppointmentDto,
  UpdateAppointmentDto,
  ApproveAppointmentDto,
  DenyAppointmentDto,
} from '@optimistic-tanuki/models';
import { AppointmentEntity } from './entities/appointment.entity';
import { InvoiceEntity } from './entities/invoice.entity';
import { AvailabilityEntity } from './entities/availability.entity';
import { AvailabilityOverrideEntity } from './entities/availability-override.entity';

@Injectable()
export class AppointmentsService {
  private readonly bookingTimeZone =
    process.env['BUSINESS_TIME_ZONE'] || 'America/New_York';

  constructor(
    @InjectRepository(AppointmentEntity)
    private readonly appointmentRepository: Repository<AppointmentEntity>,
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepository: Repository<InvoiceEntity>,
    @InjectRepository(AvailabilityEntity)
    private readonly availabilityRepository: Repository<AvailabilityEntity>,
    @InjectRepository(AvailabilityOverrideEntity)
    private readonly availabilityOverrideRepository: Repository<AvailabilityOverrideEntity>
  ) {}

  async create(
    createAppointmentDto: CreateAppointmentDto
  ): Promise<AppointmentEntity> {
    return this.appointmentRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        await this.lockWindow(createAppointmentDto, manager);
        const repo = manager.getRepository(AppointmentEntity);
        return repo.save(
          repo.create({ ...createAppointmentDto, status: 'pending' })
        );
      }
    );
  }

  async lockWindow(
    createAppointmentDto: CreateAppointmentDto,
    manager: EntityManager
  ) {
    // Lock before reading availability so a waiting writer sees the previous commit.
    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('store-booking:' || $1,0))",
      [createAppointmentDto.ownerId?.toLowerCase() || 'unassigned']
    );
    await this.assertAvailableWindow(createAppointmentDto, manager);
  }
  private async assertAvailableWindow(
    createAppointmentDto: CreateAppointmentDto,
    manager: EntityManager
  ): Promise<void> {
    const start = new Date(createAppointmentDto.startTime);
    const end = new Date(createAppointmentDto.endTime);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      throw new BadRequestException('Booking window is invalid.');
    }

    const overrides = await manager
      .getRepository(AvailabilityOverrideEntity)
      .find({
        where: {
          ownerId: createAppointmentDto.ownerId ?? IsNull(),
          isActive: true,
          startTime: LessThan(end),
          endTime: MoreThan(start),
        },
        order: { startTime: 'ASC' },
      });

    const blockingOverride = overrides.find(
      (entry) => entry.mode === AvailabilityOverrideMode.BLOCKED
    );
    if (blockingOverride) {
      throw new BadRequestException('Selected time is unavailable.');
    }

    const openingOverride = overrides.find(
      (entry) =>
        entry.mode === AvailabilityOverrideMode.AVAILABLE &&
        new Date(entry.startTime) <= start &&
        new Date(entry.endTime) >= end
    );
    if (!openingOverride) {
      const dayOfWeek = this.getDayOfWeekInBookingTimeZone(start);
      const matchingAvailabilities = await manager
        .getRepository(AvailabilityEntity)
        .find({
          where: {
            ownerId: createAppointmentDto.ownerId ?? IsNull(),
            dayOfWeek,
            isActive: true,
          },
          order: { startTime: 'ASC' },
        });

      const startClock = this.toTimeStringInBookingTimeZone(start);
      const endClock = this.toTimeStringInBookingTimeZone(end);
      const match = matchingAvailabilities.find(
        (entry) => entry.startTime <= startClock && entry.endTime >= endClock
      );

      if (
        !match ||
        endClock <= startClock ||
        end.getTime() - start.getTime() >= 86400000
      ) {
        throw new BadRequestException(
          'Selected time is outside the published availability.'
        );
      }
    }
    const conflictingAppointments = await manager
      .getRepository(AppointmentEntity)
      .find({
        where: {
          ownerId: createAppointmentDto.ownerId ?? IsNull(),
          ...(!createAppointmentDto.ownerId && createAppointmentDto.resourceId
            ? { resourceId: createAppointmentDto.resourceId }
            : {}),
          startTime: LessThan(end),
          endTime: MoreThan(start),
        } as never,
      });
    const hasConflict = conflictingAppointments.some((appointment) => {
      if (
        appointment.status === 'cancelled' ||
        appointment.status === 'released' ||
        appointment.status === 'refunded' ||
        appointment.status === 'denied'
      ) {
        return false;
      }

      const appointmentStart = new Date(appointment.startTime);
      const appointmentEnd = new Date(appointment.endTime);
      return appointmentStart < end && appointmentEnd > start;
    });

    if (hasConflict) {
      throw new BadRequestException('Selected time is no longer available.');
    }
  }

  private getZonedDateParts(date: Date): {
    weekday: number;
    hours: string;
    minutes: string;
    seconds: string;
  } {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: this.bookingTimeZone,
      hour12: false,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = formatter.formatToParts(date);
    const partMap = new Map(parts.map((part) => [part.type, part.value]));
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };

    return {
      weekday: weekdayMap[partMap.get('weekday') ?? 'Sun'] ?? 0,
      hours: partMap.get('hour') ?? '00',
      minutes: partMap.get('minute') ?? '00',
      seconds: partMap.get('second') ?? '00',
    };
  }

  private getDayOfWeekInBookingTimeZone(date: Date): number {
    return this.getZonedDateParts(date).weekday;
  }

  private toTimeStringInBookingTimeZone(date: Date): string {
    const { hours, minutes, seconds } = this.getZonedDateParts(date);
    return `${hours}:${minutes}:${seconds}`;
  }

  async findAll(ownerId?: string | null): Promise<AppointmentEntity[]> {
    return this.appointmentRepository.find({
      where: ownerId ? ({ ownerId } as never) : undefined,
      relations: ['product', 'resource'],
      order: { createdAt: 'DESC' },
    });
  }

  /** Appointments waiting for approval: a true total. */
  async countPending(): Promise<{ total: number; oldest: string | null }> {
    const pending = () =>
      this.appointmentRepository
        .createQueryBuilder('appointment')
        .where('LOWER(appointment.status) IN (:...waiting)', {
          waiting: ['pending', 'requested', 'awaiting_approval'],
        });
    const total = await pending().getCount();
    const first = total
      ? await pending().orderBy('appointment.createdAt', 'ASC').getOne()
      : null;
    return { total, oldest: first?.createdAt?.toISOString() ?? null };
  }

  async findUserAppointments(
    userId: string,
    ownerId?: string | null
  ): Promise<AppointmentEntity[]> {
    return this.appointmentRepository.find({
      where: ownerId ? ({ userId, ownerId } as never) : ({ userId } as never),
      relations: ['product', 'resource'],
      order: { createdAt: 'DESC' },
    });
  }

  async findUserInvoices(
    userId: string,
    ownerId?: string | null
  ): Promise<InvoiceEntity[]> {
    if (!ownerId) {
      return this.invoiceRepository.find({
        where: { userId },
        order: { createdAt: 'DESC' },
      });
    }

    return this.invoiceRepository
      .createQueryBuilder('invoice')
      .innerJoin(
        AppointmentEntity,
        'appointment',
        'appointment.id = invoice.appointmentId'
      )
      .where('invoice.userId = :userId', { userId })
      .andWhere('appointment.ownerId = :ownerId', { ownerId })
      .orderBy('invoice.createdAt', 'DESC')
      .getMany();
  }

  async findOne(id: string): Promise<AppointmentEntity> {
    return this.appointmentRepository.findOne({
      where: { id },
      relations: ['product', 'resource'],
    });
  }

  private async updateLegacy(id: string, changes: Partial<AppointmentEntity>) {
    const result = await this.appointmentRepository.update(
      {
        id,
        status: Not(
          In(['reserved', 'paid', 'fulfilled', 'refunded', 'released'])
        ),
      },
      changes
    );
    if (result?.affected === 0)
      throw new BadRequestException(
        'Checkout bookings must be managed through their receipt.'
      );
  }

  async update(
    id: string,
    updateAppointmentDto: UpdateAppointmentDto
  ): Promise<AppointmentEntity> {
    await this.updateLegacy(id, updateAppointmentDto);
    return this.findOne(id);
  }

  async approve(
    id: string,
    approveDto: ApproveAppointmentDto,
    requesterOwnerId?: string
  ): Promise<AppointmentEntity> {
    const appointment = await this.findOne(id);
    this.assertOwnership(appointment?.ownerId, requesterOwnerId);

    // Calculate duration in hours
    const startTime = new Date(appointment.startTime);
    const endTime = new Date(appointment.endTime);

    // Validate that endTime is after startTime
    if (endTime <= startTime) {
      throw new Error('End time must be after start time');
    }

    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    // Determine hourly rate
    let hourlyRate = approveDto.hourlyRate;

    // If no hourly rate provided and not a free consultation, try to get from availability
    if (!hourlyRate && !appointment.isFreeConsultation) {
      const dayOfWeek = startTime.getDay();
      const availability = await this.availabilityRepository.findOne({
        where: {
          dayOfWeek,
          isActive: true,
        },
      });
      if (availability) {
        hourlyRate = Number(availability.hourlyRate);
      }
    }

    // Calculate total cost
    let totalCost = 0;
    if (!appointment.isFreeConsultation && hourlyRate) {
      totalCost = hourlyRate * durationHours;
    }

    await this.updateLegacy(id, {
      status: 'approved',
      hourlyRate,
      totalCost,
      notes: approveDto.notes,
    });

    return this.findOne(id);
  }

  async deny(
    id: string,
    denyDto: DenyAppointmentDto
  ): Promise<AppointmentEntity> {
    await this.updateLegacy(id, {
      status: 'denied',
      denialReason: denyDto.denialReason,
    });
    return this.findOne(id);
  }

  async cancel(id: string): Promise<AppointmentEntity> {
    await this.updateLegacy(id, { status: 'cancelled' });
    return this.findOne(id);
  }

  async complete(
    id: string,
    requesterOwnerId?: string
  ): Promise<AppointmentEntity> {
    if (requesterOwnerId) {
      const appointment = await this.findOne(id);
      this.assertOwnership(appointment?.ownerId, requesterOwnerId);
    }
    await this.updateLegacy(id, { status: 'completed' });
    return this.findOne(id);
  }

  async generateInvoice(
    id: string,
    requesterOwnerId?: string
  ): Promise<InvoiceEntity> {
    const appointment = await this.findOne(id);

    if (!appointment) {
      throw new Error('Appointment not found');
    }

    this.assertOwnership(appointment.ownerId, requesterOwnerId);

    if (appointment.status !== 'completed') {
      throw new Error('Can only generate invoices for completed appointments');
    }

    if (appointment.isFreeConsultation) {
      throw new Error('Cannot generate invoice for free consultations');
    }

    // Generate invoice number with timestamp and random component for uniqueness
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, '0');
    const invoiceNumber = `INV-${timestamp}-${random}`;

    const invoice = this.invoiceRepository.create({
      appointmentId: appointment.id,
      userId: appointment.userId,
      invoiceNumber,
      amount: appointment.totalCost || 0,
      currency: 'USD',
      status: 'unpaid',
    });

    return this.invoiceRepository.save(invoice);
  }

  async payInvoice(id: string, userId: string): Promise<InvoiceEntity> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id, userId },
    });

    if (!invoice) {
      throw new Error('Invoice not found');
    }

    await this.invoiceRepository.update(id, {
      status: 'paid',
      paidAt: new Date(),
    });

    return this.invoiceRepository.findOne({
      where: { id },
    });
  }

  private assertOwnership(
    entityOwnerId: string | null | undefined,
    requesterOwnerId?: string
  ): void {
    if (
      requesterOwnerId &&
      entityOwnerId &&
      entityOwnerId !== requesterOwnerId
    ) {
      throw new ForbiddenException(
        'You do not have permission to modify this booking.'
      );
    }
  }
}
