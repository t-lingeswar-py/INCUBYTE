import { BookingStatus, Prisma, PrismaClient } from '@prisma/client';
import type { BookingRecord, BookingRepository } from '../services/booking.service';

type BookingTransaction = Prisma.TransactionClient;

function toBookingRecord(
  booking: Prisma.BookingGetPayload<{
    include: { event: { select: { title: true; venue: true; startAt: true } } };
  }>,
): BookingRecord {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    quantity: booking.quantity,
    unitPrice: booking.unitPrice.toFixed(2),
    total: booking.total.toFixed(2),
    status: booking.status,
    createdAt: booking.createdAt,
    event: booking.event,
  };
}

const bookingEvent = {
  title: true,
  venue: true,
  startAt: true,
} as const;

export function createBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    async book(userId, eventId, quantity) {
      return prisma.$transaction(async (transaction: BookingTransaction) => {
        const event = await transaction.event.findUnique({
          where: { id: eventId },
          select: { startAt: true, availableSeats: true, price: true },
        });
        if (!event) {
          return { status: 'not_found' as const };
        }
        if (event.startAt <= new Date()) {
          return { status: 'event_started' as const };
        }
        if (event.availableSeats < quantity) {
          return { status: 'insufficient_seats' as const };
        }

        const updatedEvents = await transaction.event.updateMany({
          where: {
            id: eventId,
            startAt: { gt: new Date() },
            availableSeats: { gte: quantity },
          },
          data: {
            availableSeats: { decrement: quantity },
            updatedAt: new Date(),
          },
        });
        if (updatedEvents.count !== 1) {
          const currentEvent = await transaction.event.findUnique({
            where: { id: eventId },
            select: { startAt: true, availableSeats: true },
          });
          if (!currentEvent) {
            return { status: 'not_found' as const };
          }
          if (currentEvent.startAt <= new Date()) {
            return { status: 'event_started' as const };
          }
          return { status: 'insufficient_seats' as const };
        }

        const unitPrice = event.price;
        const total = unitPrice.mul(quantity);
        const booking = await transaction.booking.create({
          data: {
            userId,
            eventId,
            quantity,
            unitPrice,
            total,
            status: BookingStatus.CONFIRMED,
          },
          include: { event: { select: bookingEvent } },
        });
        return { status: 'booked' as const, booking: toBookingRecord(booking) };
      });
    },

    async cancelConfirmed(bookingId, userId) {
      return prisma.$transaction(async (transaction: BookingTransaction) => {
        const existingBooking = await transaction.booking.findUnique({
          where: { id: bookingId },
          include: { event: { select: bookingEvent } },
        });
        if (!existingBooking) {
          return { status: 'not_found' as const };
        }
        if (existingBooking.userId !== userId) {
          return { status: 'not_owned' as const };
        }
        if (existingBooking.status !== BookingStatus.CONFIRMED) {
          return { status: 'already_cancelled' as const };
        }

        const lockedEvents = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Event"
          WHERE "id" = ${existingBooking.eventId}::uuid
          FOR UPDATE
        `;
        if (lockedEvents.length !== 1) {
          throw new Error('Booking references an event that no longer exists.');
        }

        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
          include: { event: { select: bookingEvent } },
        });
        if (!booking || booking.userId !== userId) {
          return { status: 'not_found' as const };
        }
        if (booking.status !== BookingStatus.CONFIRMED) {
          return { status: 'already_cancelled' as const };
        }
        if (booking.event.startAt <= new Date()) {
          return { status: 'event_started' as const };
        }

        const transition = await transaction.booking.updateMany({
          where: {
            id: bookingId,
            userId,
            status: BookingStatus.CONFIRMED,
          },
          data: { status: BookingStatus.CANCELLED },
        });
        if (transition.count !== 1) {
          const current = await transaction.booking.findUnique({
            where: { id: bookingId },
            select: { status: true },
          });
          return current?.status === BookingStatus.CANCELLED
            ? { status: 'already_cancelled' as const }
            : { status: 'event_started' as const };
        }

        const restored = await transaction.$queryRaw<Array<{ id: string }>>`
          UPDATE "Event"
          SET "availableSeats" = "availableSeats" + ${booking.quantity},
              "updatedAt" = NOW()
          WHERE "id" = ${booking.eventId}::uuid
            AND "availableSeats" <= "capacity" - ${booking.quantity}
          RETURNING "id"
        `;
        if (restored.length !== 1) {
          throw new Error('Could not restore seats after cancelling a confirmed booking.');
        }

        const updatedBooking = await transaction.booking.findUniqueOrThrow({
          where: { id: bookingId },
          include: { event: { select: bookingEvent } },
        });
        return { status: 'cancelled' as const, booking: toBookingRecord(updatedBooking) };
      });
    },

    async listForUser(userId) {
      const bookings = await prisma.booking.findMany({
        where: { userId },
        include: { event: { select: bookingEvent } },
        orderBy: { createdAt: 'desc' },
      });
      return bookings.map(toBookingRecord);
    },
  };
}
