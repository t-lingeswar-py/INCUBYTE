import request from 'supertest';
import { createApp } from '../src/app';

describe('POST /api/auth/register', () => {
  const create = jest.fn();
  const hashPassword = jest.fn();
  const app = createApp({ users: { create }, hashPassword });

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockImplementation(async (user) => ({
      id: 'user-1',
      ...user,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    }));
    hashPassword.mockResolvedValue('hashed-password');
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
});
