import {
  EventCapacityConflictError,
  EventHasBookingsError,
  EventNotFoundError,
  createEvent,
  deleteEvent,
  listUpcomingEvents,
  updateEvent,
} from '../src/services/event.service';

const future = new Date('2027-01-01T20:00:00.000Z');
const eventRecord = {
  id: 'event-1',
  title: 'Winter Concert',
  description: 'Live music',
  venue: 'Main Hall',
  startAt: future,
  price: '25.00',
  capacity: 100,
  availableSeats: 100,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

describe('event services', () => {
  it('creates an event with all seats initially available', async () => {
    const create = jest.fn().mockResolvedValue(eventRecord);
    const repository = { create };

    await expect(
      createEvent(
        {
          title: 'Winter Concert',
          description: 'Live music',
          venue: 'Main Hall',
          startAt: future,
          price: '25.00',
          capacity: 100,
        },
        repository,
      ),
    ).resolves.toEqual(eventRecord);
    expect(create).toHaveBeenCalledWith({
      title: 'Winter Concert',
      description: 'Live music',
      venue: 'Main Hall',
      startAt: future,
      price: '25.00',
      capacity: 100,
      availableSeats: 100,
    });
  });

  it('rejects event creation with past dates, invalid capacity, or invalid money', async () => {
    const create = jest.fn();
    const repository = { create };
    const input = {
      title: 'Winter Concert',
      description: 'Live music',
      venue: 'Main Hall',
      startAt: future,
      price: '25.00',
      capacity: 100,
    };

    await expect(
      createEvent({ ...input, startAt: new Date('2020-01-01') }, repository),
    ).rejects.toThrow('Event must start in the future.');
    await expect(createEvent({ ...input, capacity: 0 }, repository)).rejects.toThrow(
      'Capacity must be a positive whole number.',
    );
    await expect(createEvent({ ...input, price: '1.999' }, repository)).rejects.toThrow(
      'Price must be a positive amount with at most two decimals.',
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('does not allow lowering capacity below confirmed tickets', async () => {
    const update = jest.fn().mockResolvedValue({ status: 'capacity_conflict' });
    await expect(updateEvent('event-1', { capacity: 5 }, { update })).rejects.toBeInstanceOf(
      EventCapacityConflictError,
    );
  });

  it('lists upcoming events using a default lower date bound', async () => {
    const listUpcoming = jest.fn().mockResolvedValue([eventRecord]);
    const before = Date.now();

    await expect(listUpcomingEvents({}, { listUpcoming })).resolves.toEqual([eventRecord]);

    const filters = listUpcoming.mock.calls[0][0];
    expect(filters.from.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('rejects deletion if the event has booking history', async () => {
    const deleteIfUnbooked = jest.fn().mockResolvedValue('has_bookings');
    await expect(deleteEvent('event-1', { deleteIfUnbooked })).rejects.toBeInstanceOf(
      EventHasBookingsError,
    );
  });

  it('reports a missing event when an update or deletion affects no event', async () => {
    const update = jest.fn().mockResolvedValue({ status: 'not_found' });
    const deleteIfUnbooked = jest.fn().mockResolvedValue('not_found');

    await expect(updateEvent('missing', { title: 'Changed' }, { update })).rejects.toBeInstanceOf(
      EventNotFoundError,
    );
    await expect(deleteEvent('missing', { deleteIfUnbooked })).rejects.toBeInstanceOf(
      EventNotFoundError,
    );
  });
});
