import request from 'supertest';
import { createApp } from '../src/app';

describe('authentication routes', () => {
  const create = jest.fn();
  const findByEmail = jest.fn();
  const hashPassword = jest.fn();
  const comparePassword = jest.fn();
  const issueToken = jest.fn();
  const app = createApp({
    jwtSecret: 'test-secret-with-enough-randomness',
    users: { create, findByEmail },
    hashPassword,
    comparePassword,
    issueToken,
    events: {
      create: jest.fn(),
      findById: jest.fn(),
      listUpcoming: jest.fn(),
      update: jest.fn(),
      deleteIfUnbooked: jest.fn(),
      addSeats: jest.fn(),
    },
    bookings: {
      book: jest.fn(),
      cancelConfirmed: jest.fn(),
      listForUser: jest.fn(),
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockImplementation(async (user) => ({
      id: 'user-1',
      ...user,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    }));
    findByEmail.mockResolvedValue({
      id: 'user-1',
      name: 'John',
      email: 'john@example.com',
      password: 'stored-hash',
      role: 'USER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    hashPassword.mockResolvedValue('hashed-password');
    comparePassword.mockResolvedValue(true);
    issueToken.mockReturnValue('signed-token');
  });

  it('registers a user and never returns the password hash', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'John',
      email: 'john@example.com',
      password: 'Password123',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      id: 'user-1',
      name: 'John',
      email: 'john@example.com',
      role: 'USER',
    });
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('rejects an invalid email and a weak password', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'John',
      email: 'not-an-email',
      password: 'weak',
    });

    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it('rejects client-supplied roles and passwords exceeding bcrypt’s byte limit', async () => {
    const role = await request(app).post('/api/auth/register').send({
      name: 'John',
      email: 'john@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(role.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'John',
        email: 'john@example.com',
        password: `${'é'.repeat(40)}Password123`,
      });
    expect(tooLong.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it('returns a conflict when the email is already registered', async () => {
    create.mockRejectedValue({ code: 'P2002' });

    const response = await request(app).post('/api/auth/register').send({
      name: 'John',
      email: 'john@example.com',
      password: 'Password123',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('logs in and returns a token without exposing the password hash', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: 'john@example.com',
      password: 'Password123',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      token: 'signed-token',
      user: {
        id: 'user-1',
        email: 'john@example.com',
        role: 'USER',
      },
    });
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('returns a generic unauthorized response for invalid credentials', async () => {
    comparePassword.mockResolvedValue(false);

    const response = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'Password123',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.body.error.message).toBe('Invalid email or password.');
  });

  it('returns the standard API error format when auth requests are rate limited', async () => {
    const limitedApp = createApp({
      jwtSecret: 'test-secret-with-enough-randomness',
      users: { create, findByEmail },
      hashPassword,
      comparePassword,
      issueToken,
      events: {
        create: jest.fn(),
        findById: jest.fn(),
        listUpcoming: jest.fn(),
        update: jest.fn(),
        deleteIfUnbooked: jest.fn(),
        addSeats: jest.fn(),
      },
      bookings: {
        book: jest.fn(),
        cancelConfirmed: jest.fn(),
        listForUser: jest.fn(),
      },
    });
    let response = await request(limitedApp).post('/api/auth/login').send({
      email: 'john@example.com',
      password: 'Password123',
    });
    for (let attempt = 1; attempt < 11; attempt += 1) {
      response = await request(limitedApp).post('/api/auth/login').send({
        email: 'john@example.com',
        password: 'Password123',
      });
    }

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
