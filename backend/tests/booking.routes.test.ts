import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';

const jwtSecret = 'test-secret-with-enough-randomness';
const userId = '550e8400-e29b-41d4-a716-446655440001';
const eventId = '550e8400-e29b-41d4-a716-446655440000';
const bookingId = '550e8400-e29b-41d4-a716-446655440002';
const booking = {
  id: bookingId,
  userId,
  eventId,
  quantity: 2,
  unitPrice: '12.35',
  total: '24.70',
  status: 'CONFIRMED',
  event: {
    title: 'Winter Concert',
    venue: 'Main Hall',
    startAt: '2027-01-01T20:00:00.000Z',
  },
};

const userToken = jwt.sign({ role: 'USER' }, jwtSecret, { subject: userId });

describe('booking routes', () => {
  const book = jest.fn();
  const cancelConfirmed = jest.fn();
  const listForUser = jest.fn();
  const app = createApp({
    jwtSecret,
    users: { create: jest.fn(), findByEmail: jest.fn() },
    hashPassword: jest.fn(),
    comparePassword: jest.fn(),
    issueToken: jest.fn(),
    events: {
      create: jest.fn(),
      findById: jest.fn(),
      listUpcoming: jest.fn(),
      update: jest.fn(),
      deleteIfUnbooked: jest.fn(),
      addSeats: jest.fn(),
    },
    bookings: { book, cancelConfirmed, listForUser },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    book.mockResolvedValue({ status: 'booked', booking });
    cancelConfirmed.mockResolvedValue({
      status: 'cancelled',
      booking: { ...booking, status: 'CANCELLED' },
    });
    listForUser.mockResolvedValue([booking]);
  });

  it('requires authentication and records a price-snapshotted booking', async () => {
    await request(app).post('/api/bookings').send({ eventId, quantity: 2 }).expect(401);

    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ eventId, quantity: 2 });
    expect(response.status).toBe(201);
    expect(response.body.booking).toMatchObject({
      quantity: 2,
      unitPrice: '12.35',
      total: '24.70',
      status: 'CONFIRMED',
    });
    expect(book).toHaveBeenCalledWith(userId, eventId, 2);
  });

  it('returns only the authenticated user’s booking history', async () => {
    const response = await request(app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${userToken}`);
    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(1);
    expect(listForUser).toHaveBeenCalledWith(userId);
  });

  it('cancels the owner’s booking and maps non-owner access to not found', async () => {
    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(response.status).toBe(200);
    expect(response.body.booking.status).toBe('CANCELLED');
    expect(cancelConfirmed).toHaveBeenCalledWith(bookingId, userId);

    cancelConfirmed.mockResolvedValueOnce({ status: 'not_owned' });
    const otherOwner = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(otherOwner.status).toBe(404);
    expect(otherOwner.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('rejects invalid quantities before reaching the booking repository', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ eventId, quantity: 0 });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(book).not.toHaveBeenCalled();
  });
});
