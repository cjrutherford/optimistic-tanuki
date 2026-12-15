import { FindOptionsWhere } from 'typeorm';

/**
 * A minimal in-memory stand-in for the slice of the TypeORM repository API the
 * services use. It enforces what the database would: the version guard on
 * `update`, and unique violations via the `unique` callback.
 */
export interface Row {
  id: string;
}

type Where<T> = FindOptionsWhere<T> & Record<string, unknown>;

export class FakeRepository<T extends Row> {
  rows: T[] = [];
  readonly manager = {
    transaction: (run: (manager: unknown) => Promise<unknown>) =>
      run({
        findOneOrFail: async () => ({}),
        getRepository: () => this,
      }),
  };
  private seq = 0;

  constructor(
    private readonly defaults: () => Partial<T> = () => ({}),
    private readonly unique: (a: T, b: T) => boolean = () => false
  ) {}

  private matches(row: T, where: Where<T> | Where<T>[] | undefined): boolean {
    if (!where) return true;
    if (Array.isArray(where)) return where.some((w) => this.matches(row, w));
    return Object.entries(where).every(([key, expected]) => {
      const actual = (row as Record<string, unknown>)[key];
      if (
        expected !== null &&
        typeof expected === 'object' &&
        '_type' in (expected as object)
      ) {
        const op = expected as { _type: string; _value: Date | string };
        if (op._type === 'ilike') {
          const needle = String(op._value)
            .replace(/^%|%$/g, '')
            .replace(/\\([%_\\])/g, '$1')
            .toLowerCase();
          return String(actual).toLowerCase().includes(needle);
        }
        return (
          op._type === 'moreThan' && (actual as Date) > (op._value as Date)
        );
      }
      return actual === expected;
    });
  }

  create(partial: Partial<T>): T {
    return { ...this.defaults(), ...partial } as T;
  }

  async save(entity: T): Promise<T> {
    const idx = entity.id ? this.rows.findIndex((r) => r.id === entity.id) : -1;
    if (idx >= 0) {
      this.rows[idx] = entity;
      return entity;
    }
    const row = {
      ...entity,
      id: `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`,
      createdAt: (entity as { createdAt?: Date }).createdAt ?? new Date(),
      updatedAt: (entity as { updatedAt?: Date }).updatedAt ?? new Date(),
    } as T;
    if (this.rows.some((r) => this.unique(r, row))) {
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    }
    this.rows.push(row);
    return row;
  }

  private ordered(rows: T[], order?: Record<string, 'ASC' | 'DESC'>): T[] {
    if (!order) return rows;
    const entries = Object.entries(order);
    return [...rows].sort((a, b) => {
      for (const [key, dir] of entries) {
        const av = (a as Record<string, unknown>)[key] as
          | number
          | string
          | Date;
        const bv = (b as Record<string, unknown>)[key] as
          | number
          | string
          | Date;
        if (av < bv) return dir === 'ASC' ? -1 : 1;
        if (av > bv) return dir === 'ASC' ? 1 : -1;
      }
      return 0;
    });
  }

  async find(opts?: {
    where?: Where<T> | Where<T>[];
    order?: Record<string, 'ASC' | 'DESC'>;
  }): Promise<T[]> {
    return this.ordered(
      this.rows.filter((r) => this.matches(r, opts?.where)),
      opts?.order
    ).map((r) => ({ ...r }));
  }

  async findAndCount(opts?: {
    where?: Where<T> | Where<T>[];
    order?: Record<string, 'ASC' | 'DESC'>;
    skip?: number;
    take?: number;
  }): Promise<[T[], number]> {
    const all = await this.find(opts);
    const skip = opts?.skip ?? 0;
    return [
      all.slice(skip, opts?.take ? skip + opts.take : undefined),
      all.length,
    ];
  }

  async findOne(opts?: {
    where?: Where<T> | Where<T>[];
    order?: Record<string, 'ASC' | 'DESC'>;
  }): Promise<T | null> {
    return (await this.find(opts))[0] ?? null;
  }

  async findOneOrFail(opts?: { where?: Where<T> }): Promise<T> {
    const row = await this.findOne(opts);
    if (!row) throw new Error('not found');
    return row;
  }

  async update(
    where: Where<T>,
    patch: Partial<T>
  ): Promise<{ affected: number }> {
    let affected = 0;
    this.rows = this.rows.map((r) => {
      if (!this.matches(r, where)) return r;
      affected += 1;
      return { ...r, ...patch };
    });
    return { affected };
  }
}
