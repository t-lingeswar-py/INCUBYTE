import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { createApp } from './app';
import { createBookingRepository } from './repositories/booking.repository';
import { createEventRepository } from './repositories/event.repository';
import { createUserRepository } from './repositories/user.repository';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32 || jwtSecret.startsWith('replace-with-')) {
  throw new Error('JWT_SECRET must contain at least 32 characters before starting the backend.');
}
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be set before starting the backend.');
}

const prisma = new PrismaClient();
const app = createApp({
  jwtSecret,
  users: createUserRepository(prisma),
  hashPassword: bcrypt.hash,
  comparePassword: bcrypt.compare,
  issueToken: (user) =>
    jwt.sign({ role: user.role }, jwtSecret, {
      subject: user.id,
      expiresIn: '1h',
      algorithm: 'HS256',
    }),
  events: createEventRepository(prisma),
  bookings: createBookingRepository(prisma),
});
const port = Number(process.env.PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a whole number between 1 and 65535.');
}
let server: ReturnType<typeof app.listen> | undefined;

async function start(): Promise<void> {
  await prisma.$connect();
  server = app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}

async function shutDown(): Promise<void> {
  if (!server) {
    await prisma.$disconnect();
    return;
  }
  server.close(async (error) => {
    await prisma.$disconnect();
    if (error) {
      console.error('Failed to close the HTTP server cleanly.', error);
      process.exitCode = 1;
    }
  });
}

void start().catch(async (error: unknown) => {
  console.error('Failed to start the backend.', error);
  await prisma.$disconnect();
  process.exitCode = 1;
});

process.on('SIGINT', () => void shutDown());
process.on('SIGTERM', () => void shutDown());
