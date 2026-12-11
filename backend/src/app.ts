import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import {
  InvalidCredentialsError,
  loginUser,
  registerUser,
  type LoginUserDependencies,
  type RegisterUserDependencies,
} from './services/auth.service';
import { authenticate, requireRole } from './middleware/auth.middleware';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  EventCapacityConflictError,
  EventHasBookingsError,
  EventNotFoundError,
  getEvent,
  listUpcomingEvents,
  type EventFilters,
  type EventRepository,
  updateEvent,
} from './services/event.service';
import {
  BookingNotCancellableError,
  BookingNotFoundError,
  bookTickets,
  cancelBooking,
  EventNotBookableError,
  InsufficientSeatsError,
  listUserBookings,
  type BookingRepository,
} from './services/booking.service';

const registrationSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(8)
      .refine(
        (password) => Buffer.byteLength(password, 'utf8') <= 72,
        'Password must be 72 UTF-8 bytes or fewer.',
      )
      .regex(/[a-z]/, 'Password must contain a lowercase letter')
      .regex(/[A-Z]/, 'Password must contain an uppercase letter')
      .regex(/[0-9]/, 'Password must contain a number'),
  })
  .strict();

const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(1)
      .max(128)
      .refine(
        (password) => Buffer.byteLength(password, 'utf8') <= 72,
        'Password must be 72 UTF-8 bytes or fewer.',
      ),
  })
  .strict();

const priceSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/)
  .refine((value) => Number(value) > 0);

const createEventSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(10000),
    venue: z.string().trim().min(1).max(200),
    startAt: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value)),
    price: priceSchema,
    capacity: z.number().int().min(1).max(2147483647),
  })
  .strict();

const updateEventSchema = createEventSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const eventFiltersSchema = z
  .object({
    search: z.string().trim().min(1).max(200).optional(),
    venue: z.string().trim().min(1).max(200).optional(),
    from: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .optional(),
    to: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .optional(),
    minPrice: priceSchema.optional(),
    maxPrice: priceSchema.optional(),
    sort: z.enum(['date', 'price']).default('date'),
    order: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict()
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ['to'],
    message: 'End date must be on or after the start date.',
  })
  .refine(
    (value) =>
      !value.minPrice || !value.maxPrice || Number(value.minPrice) <= Number(value.maxPrice),
    {
      path: ['maxPrice'],
      message: 'Maximum price must be greater than or equal to minimum price.',
    },
  );

const eventIdSchema = z.string().uuid();

const addSeatsSchema = z
  .object({
    count: z.number().int().min(1).max(2147483647),
  })
  .strict();

const createBookingSchema = z
  .object({
    eventId: z.string().uuid(),
    quantity: z.number().int().min(1).max(2147483647),
  })
  .strict();

const bookingIdSchema = z.string().uuid();

type AppDependencies = Omit<RegisterUserDependencies, 'users'> &
  Omit<LoginUserDependencies, 'users'> & {
    users: RegisterUserDependencies['users'] & LoginUserDependencies['users'];
    jwtSecret: string;
    events: EventRepository;
    bookings: BookingRepository;
  };

export function createApp(dependencies: AppDependencies) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173' }));
  app.use(express.json({ limit: '10kb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many authentication attempts. Try again later.',
        },
      });
    },
  });

  app.post('/api/auth/register', authLimiter, async (req, res, next) => {
    const parsed = registrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }

    try {
      const user = await registerUser(parsed.data, dependencies);
      res.status(201).json({ user });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }

    try {
      const result = await loginUser(parsed.data, dependencies);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        res.status(401).json({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password.',
          },
        });
        return;
      }
      next(error);
    }
  });

  app.get('/api/events', async (req, res, next) => {
    const parsed = eventFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }

    try {
      const filters: EventFilters = parsed.data;
      const events = await listUpcomingEvents(filters, dependencies.events);
      res.status(200).json({ events });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/events/:id', async (req, res, next) => {
    const id = eventIdSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Event ID must be a UUID.' },
      });
      return;
    }
    try {
      const event = await getEvent(id.data, dependencies.events);
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  });

  const adminOnly = [authenticate(dependencies.jwtSecret), requireRole('ADMIN')];
  const authenticated = authenticate(dependencies.jwtSecret);

  app.get('/api/bookings', authenticated, async (req, res, next) => {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
      });
      return;
    }
    try {
      const bookings = await listUserBookings(userId, dependencies.bookings);
      res.status(200).json({ bookings });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/bookings', authenticated, async (req, res, next) => {
    const userId = req.auth?.userId;
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }
    if (!userId) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
      });
      return;
    }
    try {
      const booking = await bookTickets(
        userId,
        parsed.data.eventId,
        parsed.data.quantity,
        dependencies.bookings,
      );
      res.status(201).json({ booking });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/bookings/:id/cancel', authenticated, async (req, res, next) => {
    const userId = req.auth?.userId;
    const id = bookingIdSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Booking ID must be a UUID.' },
      });
      return;
    }
    if (!userId) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
      });
      return;
    }
    try {
      const booking = await cancelBooking(id.data, userId, dependencies.bookings);
      res.status(200).json({ booking });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/events', ...adminOnly, async (req, res, next) => {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }
    try {
      const event = await createEvent(parsed.data, dependencies.events);
      res.status(201).json({ event });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/events/:id', ...adminOnly, async (req, res, next) => {
    const id = eventIdSchema.safeParse(req.params.id);
    const parsed = updateEventSchema.safeParse(req.body);
    if (!id.success || !parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.success
            ? []
            : parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }
    try {
      const event = await updateEvent(id.data, parsed.data, dependencies.events);
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/events/:id', ...adminOnly, async (req, res, next) => {
    const id = eventIdSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Event ID must be a UUID.' },
      });
      return;
    }
    try {
      await deleteEvent(id.data, dependencies.events);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/events/:id/seats', ...adminOnly, async (req, res, next) => {
    const id = eventIdSchema.safeParse(req.params.id);
    const parsed = addSeatsSchema.safeParse(req.body);
    if (!id.success || !parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: parsed.success
            ? []
            : parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
      });
      return;
    }
    try {
      const event = await addEventSeats(id.data, parsed.data.count, dependencies.events);
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'The requested API resource was not found.' },
    });
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      res.status(400).json({
        error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' },
      });
      return;
    }
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists.',
        },
      });
      return;
    }
    if (error instanceof EventNotFoundError) {
      res.status(404).json({
        error: { code: 'EVENT_NOT_FOUND', message: error.message },
      });
      return;
    }
    if (error instanceof EventCapacityConflictError) {
      res.status(409).json({
        error: { code: 'EVENT_CAPACITY_CONFLICT', message: error.message },
      });
      return;
    }
    if (error instanceof EventHasBookingsError) {
      res.status(409).json({
        error: { code: 'EVENT_HAS_BOOKINGS', message: error.message },
      });
      return;
    }
    if (error instanceof BookingNotFoundError) {
      res.status(404).json({
        error: { code: 'BOOKING_NOT_FOUND', message: error.message },
      });
      return;
    }
    if (error instanceof InsufficientSeatsError) {
      res.status(409).json({
        error: { code: 'INSUFFICIENT_SEATS', message: error.message },
      });
      return;
    }
    if (error instanceof EventNotBookableError) {
      res.status(409).json({
        error: { code: 'EVENT_NOT_BOOKABLE', message: error.message },
      });
      return;
    }
    if (error instanceof BookingNotCancellableError) {
      res.status(409).json({
        error: { code: 'BOOKING_NOT_CANCELLABLE', message: error.message },
      });
      return;
    }
    if (
      error instanceof Error &&
      (error.message === 'Event must start in the future.' ||
        error.message === 'Capacity must be a positive whole number.' ||
        error.message === 'Price must be a positive amount with at most two decimals.')
    ) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: error.message },
      });
      return;
    }
    res.status(500).json({
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' },
    });
  };
  app.use(errorHandler);

  return app;
}
