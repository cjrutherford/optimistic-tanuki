import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource, EntityManager, In, MoreThan } from 'typeorm';
import { createHash } from 'node:crypto';
import { isUUID } from 'class-validator';
import type {
  CheckoutRequest,
  StorePurchase,
} from '@optimistic-tanuki/store-contracts';
import { AppointmentsService } from '../appointments/appointments.service';
import { AppointmentEntity } from '../appointments/entities/appointment.entity';
import { ResourceEntity } from '../appointments/entities/resource.entity';
import { ProductEntity } from '../products/entities/product.entity';
import { OrderEntity } from './entities/order.entity';
import { CheckoutEntity, CheckoutEntry } from './entities/checkout.entity';
import { CheckoutError, Session, TestStripe } from './stripe-test';

function check(ok: unknown, message = 'Invalid checkout request.'): asserts ok {
  if (!ok) throw new CheckoutError(message);
}
const lock = { mode: 'pessimistic_write' } as const;
@Injectable()
export class CheckoutService implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject('STORE_CONNECTION') private db: DataSource,
    private stripe: TestStripe,
    private bookings: AppointmentsService
  ) {}
  private timer?: NodeJS.Timeout;
  private cursor?: string;
  private running = false;
  private logger = new Logger(CheckoutService.name);
  onModuleInit() {
    if (this.stripe.enabled)
      this.timer = setInterval(
        () =>
          this.sweep().catch(() =>
            this.logger.error('Checkout reconciliation unavailable')
          ),
        60000
      ).unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.db.manager.find(CheckoutEntity, {
        where: {
          status: In(['opening', 'open', 'refunding']),
          ...(this.cursor ? { id: MoreThan(this.cursor) } : {}),
        },
        order: { id: 'ASC' },
        take: 20,
      });
      for (const row of rows) {
        try {
          await this.sync(
            row,
            row.status === 'refunding' ? 'refund' : 'refresh'
          );
        } catch {
          this.logger.warn('Checkout needs reconciliation ' + row.id);
        }
      }
      this.cursor = rows.length === 20 ? rows[19].id : undefined;
    } finally {
      this.running = false;
    }
  }
  async execute(req: CheckoutRequest) {
    if (req.action === 'available') return { enabled: this.stripe.enabled };
    if ('userId' in req) check(isUUID(req.userId));
    check(
      this.stripe.enabled || req.action === 'read',
      'Test checkout is unavailable.'
    );
    let row: CheckoutEntity | null;
    if (req.action === 'start') {
      check(isUUID(req.requestId) && isUUID(req.userId) && req.purchase);
      row = await this.reserve(req.userId, req.requestId, req.purchase);
    } else {
      check(isUUID(req.id));
      const operator = req.action === 'refund' || req.action === 'fulfill';
      check(operator || ('userId' in req && isUUID(req.userId)));
      row = await this.db.manager.findOneBy(CheckoutEntity, {
        id: req.id,
        ...('userId' in req ? { userId: req.userId } : {}),
      });
      check(row, 'Receipt unavailable.');
    }
    const url =
      req.action === 'read' ? undefined : await this.sync(row, req.action);
    return this.db.transaction('REPEATABLE READ', async (m) => {
      const current = await m.findOneByOrFail(CheckoutEntity, { id: row.id });
      const { id, status, lines, kind, amountCents, referenceId } = current;
      const entries = await m.find(CheckoutEntry, {
        where: { checkoutId: id },
        select: { kind: true, amountCents: true, createdAt: true },
        order: { createdAt: 'ASC' },
      });
      return {
        id,
        status,
        lines,
        kind,
        amountCents,
        referenceId,
        currency: 'USD',
        entries,
        checkoutUrl: status === 'open' ? url : undefined,
      };
    });
  }
  private reserve(userId: string, requestId: string, p: StorePurchase) {
    return this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        (userId + requestId).toLowerCase(),
      ]);
      const fingerprint = createHash('sha256')
        .update(JSON.stringify(p))
        .digest('hex');
      const old = await m.findOneBy(CheckoutEntity, { userId, requestId });
      if (old) {
        check(
          old.fingerprint === fingerprint,
          'Request already used for another purchase.'
        );
        return old;
      }
      const lines: CheckoutEntity['lines'] = [];
      let referenceId: string | null = null;
      if (p.kind === 'product') {
        check(
          Array.isArray(p.items) && p.items.length && p.items.length <= 100
        );
        const seen = new Set<string>();
        for (const item of p.items) {
          check(
            isUUID(item?.productId) &&
              Number.isInteger(item.quantity) &&
              item.quantity > 0 &&
              item.quantity <= 999
          );
          const id = item.productId.toLowerCase();
          check(!seen.has(id));
          seen.add(id);
        }
        for (const id of [...seen].sort()) {
          const item = p.items.find((i) => i.productId.toLowerCase() === id)!;
          const product = await m.findOne(ProductEntity, {
            where: { id },
            lock,
          });
          const catalog = process.env.STORE_CATALOG_ID;
          check(
            isUUID(catalog) && (!p.catalogId || p.catalogId === catalog),
            'Choose products from the Store catalog.'
          );
          check(
            product?.active &&
              product.catalogId === catalog &&
              ['physical', 'digital'].includes(product.type),
            'Product unavailable.'
          );
          check(
            product.priceCents > 0 && product.priceCents === item.priceCents,
            'Price changed. Review the cart.'
          );
          check(product.stock >= item.quantity, 'Insufficient stock.');
          await m.decrement(ProductEntity, { id }, 'stock', item.quantity);
          lines.push({
            productId: id,
            name: product.name,
            quantity: item.quantity,
            unitPriceCents: product.priceCents,
          });
        }
      } else if (p.kind === 'booking') {
        const startTime = new Date(p.startTime),
          endTime = new Date(p.endTime);
        const duration = endTime.getTime() - startTime.getTime();
        check(
          typeof p.startTime === 'string' &&
            typeof p.endTime === 'string' &&
            p.startTime.endsWith('Z') &&
            p.endTime.endsWith('Z') &&
            isUUID(p.resourceId) &&
            typeof p.title === 'string' &&
            p.title.trim().length > 0 &&
            p.title.length <= 200 &&
            startTime.getTime() > Date.now() + 45 * 60000 &&
            duration > 0 &&
            duration < 86400000 &&
            duration % 60000 === 0,
          'Choose a future booking at least 45 minutes away.'
        );
        const resource = await m.findOne(ResourceEntity, {
          where: { id: p.resourceId },
          lock,
        });
        check(
          resource?.isActive && Number(resource.hourlyRate) > 0,
          'Resource unavailable.'
        );
        const amount = Math.round(
          (Math.round(Number(resource.hourlyRate) * 100) * duration) / 3600000
        );
        check(amount === p.amountCents, 'Booking rate changed.');
        const dto = {
          userId,
          title: p.title.trim(),
          resourceId: resource.id,
          startTime,
          endTime,
          isFreeConsultation: false,
        };
        try {
          await this.bookings.lockWindow(dto, m);
        } catch (e) {
          if (e instanceof BadRequestException)
            throw new CheckoutError(e.message);
          throw e;
        }
        referenceId = (
          await m.save(AppointmentEntity, {
            ...dto,
            status: 'reserved',
            hourlyRate: resource.hourlyRate,
            totalCost: amount / 100,
          })
        ).id;
        lines.push({
          name: resource.name + ' ' + startTime.toISOString(),
          quantity: 1,
          unitPriceCents: amount,
        });
      } else {
        check(p.kind === 'donation' && Number.isInteger(p.amountCents));
        lines.push({
          name: 'HAI donation',
          quantity: 1,
          unitPriceCents: p.amountCents,
        });
      }
      const amountCents = lines.reduce(
        (n, l) => n + l.quantity * l.unitPriceCents,
        0
      );
      check(
        Number.isSafeInteger(amountCents) &&
          amountCents >= 50 &&
          amountCents <= 99999999,
        'Amount outside checkout limits.'
      );
      if (p.kind === 'product') {
        referenceId = (
          await m.save(OrderEntity, {
            userId,
            status: 'reserved',
            totalCents: amountCents,
            currency: 'USD',
            items: lines.map(({ productId, quantity, unitPriceCents }) => ({
              productId,
              quantity,
              unitPriceCents,
            })),
          })
        ).id;
      }
      return m.save(CheckoutEntity, {
        userId,
        requestId,
        fingerprint,
        kind: p.kind,
        referenceId,
        amountCents,
        lines,
        status: 'opening',
        expiresAt: new Date(Date.now() + 45 * 60000),
      });
    });
  }
  private async locked(
    id: string,
    apply: (m: EntityManager, row: CheckoutEntity) => Promise<void>
  ) {
    return this.db.transaction(async (m) => {
      const row = await m.findOneOrFail(CheckoutEntity, {
        where: { id },
        lock,
      });
      await apply(m, row);
      return m.save(row);
    });
  }
  private async reference(
    m: EntityManager,
    row: CheckoutEntity,
    status: string,
    restore = false
  ) {
    if (row.kind === 'product' && row.referenceId) {
      if (restore)
        for (const line of row.lines)
          await m.increment(
            ProductEntity,
            { id: line.productId! },
            'stock',
            line.quantity
          );
      await m.update(OrderEntity, row.referenceId, { status });
    } else if (row.kind === 'booking' && row.referenceId) {
      await m.update(AppointmentEntity, row.referenceId, {
        status: status === 'cancelled' ? 'released' : status,
      });
    }
  }
  private verify(row: CheckoutEntity, s: Session) {
    check(
      s.livemode === false &&
        /^cs_test_[a-zA-Z0-9]+$/.test(s.id) &&
        (!row.sessionId || s.id === row.sessionId) &&
        s.client_reference_id === row.id &&
        s.amount_total === row.amountCents &&
        s.currency === 'usd',
      'Payment details do not match this receipt.'
    );
  }
  private async sync(
    row: CheckoutEntity,
    action: CheckoutRequest['action']
  ): Promise<string | undefined> {
    if (action === 'fulfill') {
      await this.locked(row.id, async (m, r) => {
        if (r.status === 'fulfilled') return;
        check(
          r.status === 'paid' && r.kind !== 'donation',
          'Only paid orders and bookings can be fulfilled.'
        );
        r.status = 'fulfilled';
        await this.reference(m, r, r.status);
      });
      return;
    }
    if (action === 'refund') {
      const pending = await this.locked(row.id, async (_, r) => {
        if (r.status === 'refunded') return;
        check(
          (r.status === 'paid' || r.status === 'refunding') && r.intentId,
          'Only unfulfilled payments can be refunded.'
        );
        r.status = 'refunding';
      });
      if (pending.status === 'refunded') return;
      let refund = await this.stripe.refund(pending);
      if (refund.status === 'pending')
        refund = await this.stripe.readRefund(refund.id);
      check(
        refund.id.startsWith('re_') &&
          refund.payment_intent === pending.intentId &&
          refund.amount === pending.amountCents &&
          refund.currency === 'usd' &&
          refund.status === 'succeeded',
        'Refund not confirmed.'
      );
      await this.locked(row.id, async (m, r) => {
        if (r.status !== 'refunding') return;
        await m.insert(CheckoutEntry, {
          checkoutId: r.id,
          kind: 'refund',
          providerReference: refund.id,
          amountCents: -r.amountCents,
        });
        r.status = 'refunded';
        await this.reference(m, r, r.status, true);
      });
      return;
    }
    if (!['opening', 'open'].includes(row.status)) return;
    // No redirect is ever returned before the session id commits. Lost create
    // responses can only leave an undisclosed, time-limited hosted session.
    if (!row.sessionId && row.expiresAt.getTime() <= Date.now()) {
      await this.locked(row.id, async (m, r) => {
        if (r.status === 'opening') {
          r.status = 'expired';
          await this.reference(m, r, 'cancelled', true);
        }
      });
      return;
    }
    let session = row.sessionId
      ? await this.stripe.read(row.sessionId)
      : await this.stripe.open(row);
    this.verify(row, session);
    if (action === 'cancel' && session.status === 'open') {
      session = await this.stripe.expire(session.id);
      this.verify(row, session);
    }
    await this.locked(row.id, async (m, r) => {
      if (!['opening', 'open'].includes(r.status)) return;
      this.verify(r, session);
      r.sessionId = session.id;
      r.status = 'open';
      if (session.status === 'complete' && session.payment_status === 'paid') {
        check(
          session.payment_intent?.startsWith('pi_') && session.payment_intent
        );
        r.intentId = session.payment_intent;
        r.status = 'paid';
        await m.insert(CheckoutEntry, {
          checkoutId: r.id,
          kind: 'payment',
          providerReference: r.intentId,
          amountCents: r.amountCents,
        });
        await this.reference(m, r, r.status);
      } else if (
        session.status === 'expired' &&
        session.payment_status === 'unpaid'
      ) {
        r.status = action === 'cancel' ? 'cancelled' : 'expired';
        await this.reference(m, r, 'cancelled', true);
      }
    });
    if (
      session.status === 'open' &&
      session.url &&
      new URL(session.url).origin === 'https://checkout.stripe.com'
    )
      return session.url;
  }
}
