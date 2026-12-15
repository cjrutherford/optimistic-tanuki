import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SHARED_WHITEBOX_PROFILES } from '@optimistic-tanuki/whitebox-brand-config/models';
import { createHash, randomInt, randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { withTenantRlsTransaction } from '@optimistic-tanuki/business-security';
import {
  CreateBookingDto,
  CreateEstimateDto,
  CreateFlowAvailabilityDto,
  EstimateResultDto,
  FlowAvailabilityResponse,
  FlowBookingResponse,
  FlowSyncResponseDto,
  FlowTenantPayload,
  GetFlowStatusDto,
  JobStatusDto,
  SyncFlowDto,
} from '@optimistic-tanuki/models';
import { FlowBooking } from './entities/flow-booking.entity';
import { FlowBookingUpdate } from './entities/flow-booking-update.entity';
import { FlowEstimate } from './entities/flow-estimate.entity';

const FLOW_ARRIVAL_WINDOWS = [
  { id: 'w1', timeSlot: '8:00 AM - 10:00 AM' },
  { id: 'w2', timeSlot: '10:00 AM - 12:00 PM' },
  { id: 'w3', timeSlot: '1:00 PM - 3:00 PM' },
  { id: 'w4', timeSlot: '3:00 PM - 5:00 PM' },
];

const ESTIMATE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const START_MINUTES = [480, 600, 780, 900];
function profileFor(tenantId: string) {
  const profile = SHARED_WHITEBOX_PROFILES.find(
    (p) => p.id === tenantId && p.vertical === 'trade_field'
  );
  if (!profile) throw new NotFoundException('Field service unavailable');
  return profile;
}
function serviceFor(tenantId: string, id: string) {
  const service = profileFor(tenantId).services.find((item) => item.id === id);
  if (!service) throw new BadRequestException('Unknown service package');
  return service;
}
// A single crew per trial business. Reserve at least the full arrival window.
function windowFree(
  tenantId: string,
  serviceId: string,
  index: number,
  bookings: FlowBooking[]
) {
  const start = START_MINUTES[index];
  const end =
    start + Math.max(120, serviceFor(tenantId, serviceId).durationHours * 60);
  return (
    end <= 17 * 60 &&
    !bookings.some((b) => {
      if (b.status === 'cancelled') return false;
      const other =
        START_MINUTES[
          FLOW_ARRIVAL_WINDOWS.findIndex((w) => w.timeSlot === b.arrivalWindow)
        ];
      if (other === undefined) return true;
      return (
        other < end &&
        start <
          other +
            Math.max(120, serviceFor(tenantId, b.serviceId).durationHours * 60)
      );
    })
  );
}
function requireDate(date: string) {
  const day = new Date(date + 'T00:00:00Z');
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/New_York',
  }).format(new Date());
  if (
    !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== date ||
    date <= today
  )
    throw new BadRequestException('Choose a future service date');
}
function ownerKey(customerUserId: string | undefined, estimateId: string) {
  if (!customerUserId?.trim())
    throw new NotFoundException('Booking unavailable');
  return (
    'customer:' +
    createHash('sha256')
      .update(JSON.stringify([customerUserId, estimateId]))
      .digest('hex')
  );
}

type BookingPayload = FlowTenantPayload<CreateBookingDto> & {
  idempotencyKey?: string;
};

type SyncItemPayload = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
};

@Injectable()
export class FlowService {
  private readonly logger = new Logger(FlowService.name);

  constructor(
    @Inject('LEAD_TRACKER_CONNECTION')
    private readonly dataSource: DataSource
  ) {}

  async calculateEstimate(
    payload: FlowTenantPayload<CreateEstimateDto> & { idempotencyKey?: string }
  ): Promise<EstimateResultDto> {
    const tenantId = this.requireTenantId(payload);
    const {
      tenantId: _tenantId,
      tenantContext: _tenantContext,
      idempotencyKey,
      ...body
    } = payload;
    const dto = await this.validateDto(CreateEstimateDto, body);
    return this.transact(tenantId, async (manager) => {
      if (idempotencyKey) {
        await manager.query(
          'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
          [JSON.stringify([tenantId, 'quote', idempotencyKey])]
        );
        const existing = await manager.getRepository(FlowEstimate).findOne({
          where: { tenantId, idempotencyKey },
        });
        if (existing) {
          if (
            existing.serviceId !== dto.serviceId ||
            existing.servicePackage !== dto.servicePackage ||
            existing.condition !== dto.condition ||
            existing.size !== dto.size ||
            (existing.squareFootage ?? null) !== (dto.squareFootage ?? null)
          )
            throw new ConflictException('Estimate request changed');
          return this.toEstimateResult(existing);
        }
      }
      const pricing = this.priceEstimate(tenantId, dto);
      const estimate = manager.getRepository(FlowEstimate).create({
        tenantId,
        estimateId: `est_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        idempotencyKey: idempotencyKey ?? null,
        serviceId: dto.serviceId,
        servicePackage: dto.servicePackage,
        serviceName: pricing.serviceName,
        size: dto.size,
        condition: dto.condition,
        squareFootage: dto.squareFootage ?? null,
        tradeType: dto.tradeType ?? null,
        basePrice: pricing.basePrice,
        conditionMultiplier: pricing.conditionMultiplier,
        subtotal: pricing.subtotal,
        taxAmount: pricing.taxAmount,
        depositRequired: pricing.depositRequired,
        total: pricing.total,
        currency: 'USD',
        expiresAt: new Date(Date.now() + ESTIMATE_TTL_MS),
        pricingSnapshot: pricing.snapshot,
      });
      const saved = await manager.getRepository(FlowEstimate).save(estimate);
      return this.toEstimateResult(saved);
    });
  }

  async createBooking(payload: BookingPayload): Promise<FlowBookingResponse> {
    const tenantId = this.requireTenantId(payload);
    const {
      tenantId: _tenantId,
      tenantContext: _tenantContext,
      customerUserId,
      idempotencyKey: _key,
      ...body
    } = payload;
    const dto = await this.validateDto(CreateBookingDto, body);
    return this.transact(tenantId, async (manager) => {
      if (!dto.estimateId) throw new BadRequestException('Estimate required');
      const key = ownerKey(customerUserId, dto.estimateId);
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [JSON.stringify([tenantId, 'estimate', dto.estimateId])]
      );
      const estimate = await manager.getRepository(FlowEstimate).findOne({
        where: { tenantId, estimateId: dto.estimateId },
      });
      if (!estimate) {
        throw new NotFoundException('Estimate not found for this tenant');
      }
      const existing = await manager
        .getRepository(FlowBooking)
        .findOne({ where: { tenantId, estimateId: dto.estimateId } });
      if (existing) {
        if (existing.idempotencyKey !== key)
          throw new NotFoundException('Booking unavailable');
        if (
          dto.serviceId !== existing.serviceId ||
          (dto.servicePackage &&
            dto.servicePackage !== existing.servicePackage) ||
          existing.scheduledDate !== dto.scheduledDate ||
          existing.arrivalWindow !== dto.arrivalWindow ||
          existing.customerName !== dto.customerName ||
          existing.customerEmail !== dto.customerEmail ||
          existing.customerPhone !== dto.customerPhone ||
          existing.serviceAddress !== dto.serviceAddress ||
          existing.gateCode !== (dto.gateCode ?? null) ||
          existing.notes !== (dto.notes ?? null) ||
          JSON.stringify(existing.photoUrls) !==
            JSON.stringify(dto.photoUrls ?? [])
        )
          throw new ConflictException(
            'Estimate already booked with different details'
          );
        return this.toBookingResponse(existing);
      }
      if (estimate.expiresAt.getTime() <= Date.now())
        throw new BadRequestException('Estimate has expired');
      if (
        dto.serviceId !== estimate.serviceId ||
        (dto.servicePackage && dto.servicePackage !== estimate.servicePackage)
      )
        throw new BadRequestException('Package mismatch');
      requireDate(dto.scheduledDate);
      const index = FLOW_ARRIVAL_WINDOWS.findIndex(
        (w) => w.timeSlot === dto.arrivalWindow
      );
      if (index < 0) throw new BadRequestException('Unknown arrival window');
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [JSON.stringify([tenantId, 'day', dto.scheduledDate])]
      );
      const day = await manager
        .getRepository(FlowBooking)
        .find({ where: { tenantId, scheduledDate: dto.scheduledDate } });
      if (!windowFree(tenantId, estimate.serviceId, index, day))
        throw new ConflictException('Arrival window is no longer available');
      const bookingRepo = manager.getRepository(FlowBooking);
      const booking = bookingRepo.create({
        tenantId,
        bookingId: randomUUID(),
        trackingCode: `FLW-${randomInt(100000, 1000000)}`,
        estimateId: estimate.estimateId,
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        customerEmail: dto.customerEmail,
        serviceAddress: dto.serviceAddress,
        gateCode: dto.gateCode ?? null,
        serviceId: estimate.serviceId,
        servicePackage: estimate.servicePackage,
        serviceName: estimate.serviceName,
        scheduledDate: dto.scheduledDate,
        arrivalWindow: dto.arrivalWindow,
        photoUrls: dto.photoUrls ?? [],
        totalAmount: Number(estimate.total),
        depositAmount: Number(estimate.depositRequired),
        depositPaid: false,
        status: 'scheduled',
        idempotencyKey: key,
        notes: dto.notes ?? null,
      });
      const saved = await bookingRepo.save(booking);
      await manager.getRepository(FlowBookingUpdate).save(
        manager.getRepository(FlowBookingUpdate).create({
          tenantId,
          bookingId: saved.bookingId,
          previousStatus: null,
          status: 'scheduled',
          actor: 'system',
          note: 'Booking created',
        })
      );
      this.logger.log(`Created Field Flow booking ${saved.bookingId}`);
      return this.toBookingResponse(saved);
    });
  }

  async advance(
    payload: FlowTenantPayload<{
      id: string;
      expectedStatus: string;
      status: string;
    }>
  ) {
    const tenantId = this.requireTenantId(payload);
    const actor = payload.customerUserId;
    const staff = JSON.parse(process.env.FLOW_TRIAL_STAFF || '{}')?.[tenantId];
    if (!actor || !Array.isArray(staff) || !staff.includes(actor))
      throw new ForbiddenException('Staff access required');
    if (!payload.id?.trim())
      throw new BadRequestException('Booking ID required');
    const states = [
      'scheduled',
      'en_route',
      'in_progress',
      'completed',
    ] as const;
    const step = states.findIndex(
      (status) => status === payload.expectedStatus
    );
    const next = states[step + 1];
    if (step < 0 || !next || next !== payload.status)
      throw new BadRequestException('Invalid job transition');
    return this.transact(tenantId, async (manager) => {
      const repo = manager.getRepository(FlowBooking);
      const booking = await repo.findOne({
        where: { tenantId, bookingId: payload.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!booking) throw new NotFoundException('Booking unavailable');
      if (booking.status === next) return { status: next };
      if (booking.status !== payload.expectedStatus)
        throw new ConflictException(
          'Job has changed. Refresh before continuing.'
        );
      const previousStatus = booking.status;
      booking.status = next;
      await repo.save(booking);
      await manager.getRepository(FlowBookingUpdate).save({
        tenantId,
        bookingId: booking.bookingId,
        previousStatus,
        status: next,
        actor: 'staff',
        note: 'Updated by ' + actor,
      });
      return { status: next };
    });
  }

  async getStatus(
    payload: FlowTenantPayload<GetFlowStatusDto>
  ): Promise<JobStatusDto> {
    const tenantId = this.requireTenantId(payload);
    const {
      tenantId: _tenantId,
      tenantContext: _tenantContext,
      customerUserId,
      ...body
    } = payload;
    const dto = await this.validateDto(GetFlowStatusDto, body);
    return this.transact(tenantId, async (manager) => {
      const booking = await this.findBooking(manager, tenantId, dto.id);
      if (
        !booking ||
        booking.idempotencyKey !== ownerKey(customerUserId, booking.estimateId)
      ) {
        throw new NotFoundException('Booking not found for this tenant');
      }
      return this.toJobStatus(booking);
    });
  }

  async getAvailability(
    payload: FlowTenantPayload<CreateFlowAvailabilityDto>
  ): Promise<FlowAvailabilityResponse> {
    const tenantId = this.requireTenantId(payload);
    const {
      tenantId: _tenantId,
      tenantContext: _tenantContext,
      ...body
    } = payload;
    const dto = await this.validateDto(CreateFlowAvailabilityDto, body);
    return this.transact(tenantId, async (manager) => {
      const bookings = await manager.getRepository(FlowBooking).find({
        where: {
          tenantId,
          scheduledDate: dto.date,
        },
      });
      requireDate(dto.date);
      return {
        date: dto.date,
        windows: FLOW_ARRIVAL_WINDOWS.map((window, index) => ({
          ...window,
          available: windowFree(tenantId, dto.serviceId, index, bookings),
        })),
      };
    });
  }

  async syncFlow(
    payload: FlowTenantPayload<SyncFlowDto>
  ): Promise<FlowSyncResponseDto> {
    const tenantId = this.requireTenantId(payload);
    const {
      tenantId: _tenantId,
      tenantContext: _tenantContext,
      customerUserId,
      ...body
    } = payload;
    const dto = await this.validateDto(SyncFlowDto, body);
    if (
      !customerUserId ||
      (dto.expectedCustomerId && customerUserId !== dto.expectedCustomerId)
    ) {
      throw new ForbiddenException(
        'Sign in with the account that saved this request'
      );
    }
    const results = [];
    for (const item of dto.items) {
      try {
        const bookingId = await this.syncItem(tenantId, customerUserId, {
          id: item.id,
          type: item.type,
          payload: item.payload,
          idempotencyKey: item.idempotencyKey,
        });
        results.push({
          id: item.id,
          acknowledged: true,
          ...(bookingId ? { bookingId } : {}),
        });
      } catch (error) {
        results.push({
          id: item.id,
          acknowledged: false,
          permanent: error instanceof HttpException && error.getStatus() < 500,
          error:
            error instanceof HttpException ? error.message : 'Sync item failed',
        });
      }
    }
    return { results };
  }

  private async syncItem(
    tenantId: string,
    customerUserId: string | undefined,
    item: SyncItemPayload
  ): Promise<string | undefined> {
    switch (item.type) {
      case 'estimate':
        await this.calculateEstimate({
          ...(item.payload as unknown as CreateEstimateDto),
          tenantId,
          idempotencyKey: item.idempotencyKey,
        });
        return;
      case 'booking': {
        const result = await this.createBooking({
          ...(item.payload as unknown as CreateBookingDto),
          customerUserId,
          tenantId,
          idempotencyKey: item.idempotencyKey,
        });
        return result.bookingId;
      }
      default:
        throw new BadRequestException(
          `Unsupported sync item type: ${item.type}`
        );
    }
  }

  private async findBooking(
    manager: EntityManager,
    tenantId: string,
    id: string
  ): Promise<FlowBooking | null> {
    return manager.getRepository(FlowBooking).findOne({
      where: [
        { tenantId, bookingId: id },
        { tenantId, trackingCode: id },
      ],
    });
  }

  private transact<T>(
    tenantId: string,
    operation: (manager: EntityManager) => Promise<T>
  ): Promise<T> {
    return withTenantRlsTransaction(this.dataSource, tenantId, (manager) =>
      operation(manager as unknown as EntityManager)
    );
  }

  private priceEstimate(
    tenantId: string,
    dto: CreateEstimateDto
  ): {
    serviceName: string;
    basePrice: number;
    conditionMultiplier: number;
    subtotal: number;
    taxAmount: number;
    depositRequired: number;
    total: number;
    snapshot: Record<string, unknown>;
  } {
    const profile = profileFor(tenantId);
    if (dto.servicePackage !== dto.serviceId)
      throw new BadRequestException('Package mismatch');
    const service = serviceFor(tenantId, dto.serviceId);
    const basePrice = service.basePrice;
    const sizeMultiplier =
      dto.size === 'midsize'
        ? 1.25
        : dto.size === 'large'
        ? 1.5
        : dto.size === 'commercial'
        ? 2
        : 1;
    const conditionSurcharge =
      dto.condition === 'moderate'
        ? 35
        : dto.condition === 'heavy'
        ? 75
        : dto.condition === 'severe'
        ? 140
        : 0;
    const squareFootageAdder =
      tenantId !== 'apex-detailing' &&
      dto.squareFootage &&
      dto.squareFootage > 500
        ? Math.round((dto.squareFootage - 500) * 0.2)
        : 0;
    const conditionMultiplier =
      dto.condition === 'moderate'
        ? 1.15
        : dto.condition === 'heavy'
        ? 1.3
        : dto.condition === 'severe'
        ? 1.5
        : 1;
    const subtotal =
      Math.round(
        (basePrice * sizeMultiplier + conditionSurcharge + squareFootageAdder) *
          100
      ) / 100;
    const taxAmount = Math.round(subtotal * profile.taxRate * 100) / 100;
    const total = Math.round((subtotal + taxAmount) * 100) / 100;
    const depositRequired = Math.min(profile.fixedDeposit, total);
    return {
      serviceName: service.name,
      basePrice,
      conditionMultiplier,
      subtotal,
      taxAmount,
      depositRequired,
      total,
      snapshot: {
        servicePackage: dto.servicePackage,
        serviceId: dto.serviceId,
        size: dto.size,
        condition: dto.condition,
        squareFootage: dto.squareFootage ?? null,
        tradeType: dto.tradeType ?? null,
        basePrice,
        sizeMultiplier,
        conditionSurcharge,
        squareFootageAdder,
        taxRate: profile.taxRate,
      },
    };
  }

  private toEstimateResult(estimate: FlowEstimate): EstimateResultDto {
    return {
      estimateId: estimate.estimateId,
      serviceId: estimate.serviceId,
      serviceName: estimate.serviceName,
      basePrice: Number(estimate.basePrice),
      conditionMultiplier: Number(estimate.conditionMultiplier),
      subtotal: Number(estimate.subtotal),
      taxAmount: Number(estimate.taxAmount),
      depositRequired: Number(estimate.depositRequired),
      total: Number(estimate.total),
      currency: estimate.currency,
      expiresAt: estimate.expiresAt.toISOString(),
    };
  }

  private toBookingResponse(booking: FlowBooking): FlowBookingResponse {
    return {
      bookingId: booking.bookingId,
      trackingCode: booking.trackingCode,
      status: booking.status,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      customerPhone: booking.customerPhone,
      serviceAddress: booking.serviceAddress,
      scheduledDate: booking.scheduledDate,
      arrivalWindow: booking.arrivalWindow,
      serviceName: booking.serviceName,
      totalAmount: Number(booking.totalAmount),
      depositAmount: Number(booking.depositAmount),
      createdAt: booking.createdAt.toISOString(),
    };
  }

  private toJobStatus(booking: FlowBooking): JobStatusDto {
    return {
      id: booking.bookingId,
      bookingId: booking.bookingId,
      trackingCode: booking.trackingCode,
      status: booking.status,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      serviceName: booking.serviceName,
      serviceAddress: booking.serviceAddress,
      scheduledDate: booking.scheduledDate,
      arrivalWindow: booking.arrivalWindow,
      depositPaid: booking.depositPaid,
      depositAmount: Number(booking.depositAmount),
      totalAmount: Number(booking.totalAmount),
      reviewPromptEligible: false,
      updatedAt: booking.updatedAt.toISOString(),
    };
  }

  private requireTenantId(payload: { tenantId?: unknown }): string {
    if (typeof payload.tenantId !== 'string' || !payload.tenantId.trim()) {
      throw new BadRequestException('Tenant context is required');
    }
    return payload.tenantId;
  }

  private async validateDto<T extends object>(
    type: new () => T,
    value: unknown
  ): Promise<T> {
    const instance = plainToInstance(type, value);
    const errors = await validate(instance, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      throw new BadRequestException('Invalid Flow payload');
    }
    return instance;
  }
}
