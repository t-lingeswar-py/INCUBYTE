export interface EventRecord {
  id: string;
  title: string;
  description: string;
  venue: string;
  startAt: Date;
  price: string;
  capacity: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  title: string;
  description: string;
  venue: string;
  startAt: Date;
  price: string;
  capacity: number;
}

export interface UpdateEventInput {
  title?: string;
  description?: string;
  venue?: string;
  startAt?: Date;
  price?: string;
  capacity?: number;
}

export interface EventFilters {
  search?: string;
  venue?: string;
  from?: Date;
  to?: Date;
  minPrice?: string;
  maxPrice?: string;
  sort?: 'date' | 'price';
  order?: 'asc' | 'desc';
}

export interface EventRepository {
  create(data: CreateEventInput & { availableSeats: number }): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  listUpcoming(filters: EventFilters & { from: Date }): Promise<EventRecord[]>;
  update(
    id: string,
    changes: UpdateEventInput,
  ): Promise<{ status: 'updated' | 'not_found' | 'capacity_conflict'; event?: EventRecord }>;
  deleteIfUnbooked(id: string): Promise<'deleted' | 'not_found' | 'has_bookings'>;
  addSeats(id: string, count: number): Promise<EventRecord | null>;
}

export class EventNotFoundError extends Error {
  constructor() {
    super('Event was not found.');
    this.name = 'EventNotFoundError';
  }
}

export class EventCapacityConflictError extends Error {
  constructor() {
    super('Capacity cannot be lower than the number of confirmed tickets.');
    this.name = 'EventCapacityConflictError';
  }
}

export class EventHasBookingsError extends Error {
  constructor() {
    super('Events with booking history cannot be deleted.');
    this.name = 'EventHasBookingsError';
  }
}

function normalizePrice(price: string): string {
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(price)) {
    throw new Error('Price must be a positive amount with at most two decimals.');
  }
  const [whole, fraction = ''] = price.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n) {
    throw new Error('Price must be a positive amount with at most two decimals.');
  }
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

function validateFutureDate(startAt: Date): void {
  if (Number.isNaN(startAt.getTime()) || startAt.getTime() <= Date.now()) {
    throw new Error('Event must start in the future.');
  }
}

function validateCapacity(capacity: number): void {
  if (!Number.isSafeInteger(capacity) || capacity < 1) {
    throw new Error('Capacity must be a positive whole number.');
  }
}

export async function createEvent(
  input: CreateEventInput,
  repository: Pick<EventRepository, 'create'>,
): Promise<EventRecord> {
  validateFutureDate(input.startAt);
  validateCapacity(input.capacity);
  return repository.create({
    ...input,
    price: normalizePrice(input.price),
    availableSeats: input.capacity,
  });
}

export async function listUpcomingEvents(
  filters: EventFilters,
  repository: Pick<EventRepository, 'listUpcoming'>,
): Promise<EventRecord[]> {
  return repository.listUpcoming({ ...filters, from: filters.from ?? new Date() });
}

export async function getEvent(
  id: string,
  repository: Pick<EventRepository, 'findById'>,
): Promise<EventRecord> {
  const event = await repository.findById(id);
  if (!event) {
    throw new EventNotFoundError();
  }
  return event;
}

export async function updateEvent(
  id: string,
  changes: UpdateEventInput,
  repository: Pick<EventRepository, 'update'>,
): Promise<EventRecord> {
  if (changes.capacity !== undefined) {
    validateCapacity(changes.capacity);
  }
  if (changes.startAt !== undefined) {
    validateFutureDate(changes.startAt);
  }
  const normalized = {
    ...changes,
    ...(changes.price === undefined ? {} : { price: normalizePrice(changes.price) }),
  };
  const result = await repository.update(id, normalized);
  if (result.status === 'not_found') {
    throw new EventNotFoundError();
  }
  if (result.status === 'capacity_conflict') {
    throw new EventCapacityConflictError();
  }
  if (!result.event) {
    throw new Error('Event repository returned no event after a successful update.');
  }
  return result.event;
}

export async function deleteEvent(
  id: string,
  repository: Pick<EventRepository, 'deleteIfUnbooked'>,
): Promise<void> {
  const result = await repository.deleteIfUnbooked(id);
  if (result === 'not_found') {
    throw new EventNotFoundError();
  }
  if (result === 'has_bookings') {
    throw new EventHasBookingsError();
  }
}

export async function addEventSeats(
  id: string,
  count: number,
  repository: Pick<EventRepository, 'addSeats'>,
): Promise<EventRecord> {
  validateCapacity(count);
  const event = await repository.addSeats(id, count);
  if (!event) {
    throw new EventNotFoundError();
  }
  return event;
}
