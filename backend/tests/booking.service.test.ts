import {
  BookingNotCancellableError,
  BookingNotFoundError,
  InsufficientSeatsError,
  bookTickets,
  cancelBooking,
} from '../src/services/booking.service';

const booking = {
  id: '550e8400-e29b-41d4-a716-446655440002',
  userId: '550e8400-e29b-41d4-a716-446655440001',
  eventId: '550e8400-e29b-41d4-a716-446655440000',
  quantity: 2,
  unitPrice: '12.35',
  total: '24.70',
  status: 'CONFIRMED' as const,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  event: {
    title: 'Winter Concert',
    venue: 'Main Hall',
    startAt: new Date('2027-01-01T20:00:00.000Z'),
  },
};

describe('booking services', () => {
  it('creates a booking through the atomic repository and retains its price snapshot', async () => {
    const book = jest.fn().mockResolvedValue({ status: 'booked', booking });

    await expect(bookTickets(booking.userId, booking.eventId, 2, { book })).resolves.toEqual(
      booking,
    );
    expect(book).toHaveBeenCalledWith(booking.userId, booking.eventId, 2);
  });

  it('rejects invalid quantities before attempting a booking', async () => {
    const book = jest.fn();

    await expect(bookTickets(booking.userId, booking.eventId, 0, { book })).rejects.toThrow(
      'Ticket quantity must be a positive whole number.',
    );
    await expect(bookTickets(booking.userId, booking.eventId, 1.5, { book })).rejects.toThrow(
      'Ticket quantity must be a positive whole number.',
    );
    expect(book).not.toHaveBeenCalled();
  });

  it('reports insufficient inventory and missing events clearly', async () => {
    const book = jest
      .fn()
      .mockResolvedValueOnce({ status: 'insufficient_seats' })
      .mockResolvedValueOnce({ status: 'not_found' });

    await expect(bookTickets(booking.userId, booking.eventId, 1, { book })).rejects.toBeInstanceOf(
      InsufficientSeatsError,
    );
    await expect(bookTickets(booking.userId, booking.eventId, 1, { book })).rejects.toBeInstanceOf(
      BookingNotFoundError,
    );
  });

  it('cancels a confirmed booking once for its owner', async () => {
    const cancelConfirmed = jest.fn().mockResolvedValue({ status: 'cancelled', booking });

    await expect(cancelBooking(booking.id, booking.userId, { cancelConfirmed })).resolves.toEqual(
      booking,
    );
    expect(cancelConfirmed).toHaveBeenCalledWith(booking.id, booking.userId);
  });

  it('does not restore seats for a booking owned by someone else or already cancelled', async () => {
    const cancelConfirmed = jest
      .fn()
      .mockResolvedValueOnce({ status: 'not_owned' })
      .mockResolvedValueOnce({ status: 'already_cancelled' })
      .mockResolvedValueOnce({ status: 'event_started' });

    await expect(
      cancelBooking(booking.id, booking.userId, { cancelConfirmed }),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    await expect(
      cancelBooking(booking.id, booking.userId, { cancelConfirmed }),
    ).rejects.toBeInstanceOf(BookingNotCancellableError);
    await expect(
      cancelBooking(booking.id, booking.userId, { cancelConfirmed }),
    ).rejects.toBeInstanceOf(BookingNotCancellableError);
  });
});
