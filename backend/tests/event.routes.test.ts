import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import {
  EventCapacityConflictError,
  EventHasBookingsError,
  EventNotFoundError,
} from '../src/services/event.service';

const jwtSecret = 'test-secret-with-enough-randomness';
const event = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  title: 'Winter Concert',
  description: 'Live music',
  venue: 'Main Hall',
  startAt: '2027-01-01T20:00:00.000Z',
  price: '25.00',
  capacity: 100,
  availableSeats: 100,
};

function token(role: 'USER' | 'ADMIN') {
  return jwt.sign({ role }, jwtSecret, { subject: '550e8400-e29b-41d4-a716-446655440001' });
}

describe('event routes', () => {
  const create = jest.fn();
  const findById = jest.fn();
  const listUpcoming = jest.fn();
  const update = jest.fn();
  const deleteIfUnbooked = jest.fn();
  const addSeats = jest.fn();
  const app = createApp({
    jwtSecret,
    users: { create: jest.fn(), findByEmail: jest.fn() },
    hashPassword: jest.fn(),
    comparePassword: jest.fn(),
    issueToken: jest.fn(),
    events: { create, findById, listUpcoming, update, deleteIfUnbooked, addSeats },
    bookings: {
      book: jest.fn(),
      cancelConfirmed: jest.fn(),
      listForUser: jest.fn(),
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockResolvedValue(event);
    findById.mockResolvedValue(event);
    listUpcoming.mockResolvedValue([event]);
    update.mockResolvedValue({ status: 'updated', event });
    deleteIfUnbooked.mockResolvedValue('deleted');
    addSeats.mockResolvedValue(event);
  });

  it('lists upcoming events with search and venue filters', async () => {
    const response = await request(app).get(
      '/api/events?search=concert&venue=hall&sort=price&order=desc',
    );

    expect(response.status).toBe(200);
    expect(response.body.events).toHaveLength(1);
    expect(listUpcoming).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'concert',
        venue: 'hall',
        sort: 'price',
        order: 'desc',
        from: expect.any(Date),
      }),
    );
  });

  it('rejects invalid event filters', async () => {
    const response = await request(app).get('/api/events?minPrice=bad');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(listUpcoming).not.toHaveBeenCalled();
  });

  it('uses the consistent JSON error shape for unknown API routes', async () => {
    const response = await request(app).get('/api/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('returns a validation error for malformed JSON requests', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('returns event details and a not-found error', async () => {
    const response = await request(app).get(`/api/events/${event.id}`);
    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ title: event.title });

    findById.mockResolvedValueOnce(null);
    const missing = await request(app).get(`/api/events/${event.id}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('allows only admins to create events', async () => {
    const body = {
      title: 'Winter Concert',
      description: 'Live music',
      venue: 'Main Hall',
      startAt: event.startAt,
      price: '25.00',
      capacity: 100,
    };

    await request(app).post('/api/events').send(body).expect(401);
    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token('USER')}`)
      .send(body)
      .expect(403);

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token('ADMIN')}`)
      .send(body);
    expect(response.status).toBe(201);
    expect(response.body.event.id).toBe(event.id);
  });

  it('updates, deletes, and adds seats for admins with domain error responses', async () => {
    const adminToken = token('ADMIN');
    const path = `/api/events/${event.id}`;
    const updated = await request(app)
      .patch(path)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ capacity: 120 });
    expect(updated.status).toBe(200);

    const added = await request(app)
      .post(`${path}/seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 10 });
    expect(added.status).toBe(200);

    update.mockRejectedValueOnce(new EventCapacityConflictError());
    const conflict = await request(app)
      .patch(path)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ capacity: 1 });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('EVENT_CAPACITY_CONFLICT');

    deleteIfUnbooked.mockRejectedValueOnce(new EventHasBookingsError());
    const cannotDelete = await request(app)
      .delete(path)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cannotDelete.status).toBe(409);
    expect(cannotDelete.body.error.code).toBe('EVENT_HAS_BOOKINGS');

    deleteIfUnbooked.mockRejectedValueOnce(new EventNotFoundError());
    const missing = await request(app).delete(path).set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });
});
