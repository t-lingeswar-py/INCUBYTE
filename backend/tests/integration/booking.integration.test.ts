import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { createBookingRepository } from '../../src/repositories/booking.repository';

const databaseUrl = process.env.TEST_DATABASE_URL;
const prisma = new PrismaClient(
  databaseUrl ? { datasources: { db: { url: databaseUrl } } } : undefined,
);
const repository = createBookingRepository(prisma);
let connected = false;

if (!databaseUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a migrated PostgreSQL database before running integration tests.',
  );
}

describe('PostgreSQL booking transactions', () => {
  const userId = randomUUID();
  const eventId = randomUUID();
  const email = `booking-test-${userId}@example.invalid`;

  beforeAll(async () => {
    await prisma.$connect();
    connected = true;
  });

  beforeEach(async () => {
    await prisma.user.create({
      data: {
        id: userId,
        name: 'Integration User',
        email,
        password: 'not-a-real-password',
        role: 'USER',
      },
    });
    await prisma.event.create({
      data: {
        id: eventId,
        title: 'Concurrency Test',
        description: 'PostgreSQL transactional test',
        venue: 'Test Venue',
        startAt: new Date(Date.now() + 60 * 60 * 1000),
        price: '12.35',
        capacity: 2,
        availableSeats: 2,
      },
    });
  });

  afterEach(async () => {
    if (!connected) return;
    await prisma.booking.deleteMany({ where: { eventId } });
    await prisma.event.deleteMany({ where: { id: eventId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  afterAll(async () => {
    if (connected) await prisma.$disconnect();
  });

  it('prevents concurrent requests from booking more tickets than available seats', async () => {
    const results = await Promise.all([
      repository.book(userId, eventId, 2),
      repository.book(userId, eventId, 2),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual(['booked', 'insufficient_seats']);
    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    const confirmed = await prisma.booking.count({
      where: { eventId, status: 'CONFIRMED' },
    });
    expect(event.availableSeats).toBe(0);
    expect(confirmed).toBe(1);
  });

  it('restores seats exactly once when cancellation requests race', async () => {
    const booked = await repository.book(userId, eventId, 2);
    if (booked.status !== 'booked') {
      throw new Error(`Fixture booking failed: ${booked.status}`);
    }

    const cancellations = await Promise.all([
      repository.cancelConfirmed(booked.booking.id, userId),
      repository.cancelConfirmed(booked.booking.id, userId),
    ]);

    expect(cancellations.map(({ status }) => status).sort()).toEqual([
      'already_cancelled',
      'cancelled',
    ]);
    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(event.availableSeats).toBe(2);
    expect(
      await prisma.booking.count({
        where: { eventId, status: 'CANCELLED' },
      }),
    ).toBe(1);
  });
});
