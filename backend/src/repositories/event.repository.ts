import { Prisma, PrismaClient } from '@prisma/client';
import type {
  CreateEventInput,
  EventFilters,
  EventRecord,
  EventRepository,
  UpdateEventInput,
} from '../services/event.service';

type EventTransaction = Prisma.TransactionClient;

function toEventRecord(event: Prisma.EventGetPayload<Record<string, never>>): EventRecord {
  return {
    ...event,
    price: event.price.toFixed(2),
  };
}

export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    async create(data: CreateEventInput & { availableSeats: number }) {
      const event = await prisma.event.create({ data });
      return toEventRecord(event);
    },

    async findById(id: string) {
      const event = await prisma.event.findUnique({ where: { id } });
      return event ? toEventRecord(event) : null;
    },

    async listUpcoming(filters: EventFilters & { from: Date }) {
      const where: Prisma.EventWhereInput = {
        startAt: {
          gt: filters.from,
          ...(filters.to ? { lte: filters.to } : {}),
        },
        ...(filters.venue ? { venue: { contains: filters.venue, mode: 'insensitive' } } : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { description: { contains: filters.search, mode: 'insensitive' } },
                { venue: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(filters.minPrice || filters.maxPrice
          ? {
              price: {
                ...(filters.minPrice ? { gte: new Prisma.Decimal(filters.minPrice) } : {}),
                ...(filters.maxPrice ? { lte: new Prisma.Decimal(filters.maxPrice) } : {}),
              },
            }
          : {}),
      };
      const orderBy: Prisma.EventOrderByWithRelationInput =
        filters.sort === 'price'
          ? { price: filters.order ?? 'asc' }
          : { startAt: filters.order ?? 'asc' };
      const events = await prisma.event.findMany({ where, orderBy });
      return events.map(toEventRecord);
    },

    async update(id: string, changes: UpdateEventInput) {
      return prisma.$transaction(async (transaction: EventTransaction) => {
        const rows = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Event" WHERE "id" = ${id}::uuid FOR UPDATE
        `;
        if (rows.length === 0) {
          return { status: 'not_found' as const };
        }

        const existing = await transaction.event.findUnique({ where: { id } });
        if (!existing) {
          return { status: 'not_found' as const };
        }

        const capacity = changes.capacity ?? existing.capacity;
        const confirmedTickets = existing.capacity - existing.availableSeats;
        if (capacity < confirmedTickets) {
          return { status: 'capacity_conflict' as const };
        }

        const event = await transaction.event.update({
          where: { id },
          data: {
            ...changes,
            capacity,
            availableSeats: existing.availableSeats + capacity - existing.capacity,
          },
        });
        return { status: 'updated' as const, event: toEventRecord(event) };
      });
    },

    async deleteIfUnbooked(id: string) {
      return prisma.$transaction(async (transaction: EventTransaction) => {
        const rows = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Event" WHERE "id" = ${id}::uuid FOR UPDATE
        `;
        if (rows.length === 0) {
          return 'not_found' as const;
        }

        const bookingCount = await transaction.booking.count({ where: { eventId: id } });
        if (bookingCount > 0) {
          return 'has_bookings' as const;
        }

        await transaction.event.delete({ where: { id } });
        return 'deleted' as const;
      });
    },

    async addSeats(id: string, count: number) {
      return prisma.$transaction(async (transaction: EventTransaction) => {
        const rows = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Event" WHERE "id" = ${id}::uuid FOR UPDATE
        `;
        if (rows.length === 0) {
          return null;
        }

        const event = await transaction.event.update({
          where: { id },
          data: {
            capacity: { increment: count },
            availableSeats: { increment: count },
          },
        });
        return toEventRecord(event);
      });
    },
  };
}
