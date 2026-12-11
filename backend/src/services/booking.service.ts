export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  quantity: number;
  unitPrice: string;
  total: string;
  status: BookingStatus;
  createdAt: Date;
  event: {
    title: string;
    venue: string;
    startAt: Date;
  };
}

export interface BookingRepository {
  book(
    userId: string,
    eventId: string,
    quantity: number,
  ): Promise<
    | { status: 'booked'; booking: BookingRecord }
    | { status: 'not_found' | 'event_started' | 'insufficient_seats' }
  >;
  cancelConfirmed(
    bookingId: string,
    userId: string,
  ): Promise<
    | { status: 'cancelled'; booking: BookingRecord }
    | { status: 'not_found' | 'not_owned' | 'already_cancelled' | 'event_started' }
  >;
  listForUser(userId: string): Promise<BookingRecord[]>;
}

export class BookingNotFoundError extends Error {
  constructor() {
    super('Booking or event was not found.');
    this.name = 'BookingNotFoundError';
  }
}

export class InsufficientSeatsError extends Error {
  constructor() {
    super('There are not enough seats available for this event.');
    this.name = 'InsufficientSeatsError';
  }
}

export class EventNotBookableError extends Error {
  constructor() {
    super('Tickets cannot be booked after the event has started.');
    this.name = 'EventNotBookableError';
  }
}

export class BookingNotCancellableError extends Error {
  constructor() {
    super('This booking cannot be cancelled.');
    this.name = 'BookingNotCancellableError';
  }
}

export async function bookTickets(
  userId: string,
  eventId: string,
  quantity: number,
  repository: Pick<BookingRepository, 'book'>,
): Promise<BookingRecord> {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new Error('Ticket quantity must be a positive whole number.');
  }

  const result = await repository.book(userId, eventId, quantity);
  if (result.status === 'not_found') {
    throw new BookingNotFoundError();
  }
  if (result.status === 'event_started') {
    throw new EventNotBookableError();
  }
  if (result.status === 'insufficient_seats') {
    throw new InsufficientSeatsError();
  }
  if ('booking' in result) {
    return result.booking;
  }
  throw new Error('Booking repository returned an unsupported booking result.');
}

export async function cancelBooking(
  bookingId: string,
  userId: string,
  repository: Pick<BookingRepository, 'cancelConfirmed'>,
): Promise<BookingRecord> {
  const result = await repository.cancelConfirmed(bookingId, userId);
  if (result.status === 'not_found' || result.status === 'not_owned') {
    throw new BookingNotFoundError();
  }
  if (result.status === 'already_cancelled' || result.status === 'event_started') {
    throw new BookingNotCancellableError();
  }
  if ('booking' in result) {
    return result.booking;
  }
  throw new Error('Booking repository returned an unsupported cancellation result.');
}

export async function listUserBookings(
  userId: string,
  repository: Pick<BookingRepository, 'listForUser'>,
): Promise<BookingRecord[]> {
  return repository.listForUser(userId);
}
