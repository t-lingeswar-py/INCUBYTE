import { registerUser } from '../src/services/auth.service';

describe('registerUser', () => {
  it('hashes the password, assigns USER, and returns no password field', async () => {
    const create = jest.fn().mockImplementation(async (user) => ({
      id: 'user-1',
      ...user,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    }));
    const hashPassword = jest.fn().mockResolvedValue('bcrypt-hash');

    const result = await registerUser(
      { name: 'John', email: 'john@example.com', password: 'Password123' },
      { users: { create }, hashPassword },
    );

    expect(hashPassword).toHaveBeenCalledWith('Password123', 12);
    expect(create).toHaveBeenCalledWith({
      name: 'John',
      email: 'john@example.com',
      password: 'bcrypt-hash',
      role: 'USER',
    });
    expect(result).toEqual({
      id: 'user-1',
      name: 'John',
      email: 'john@example.com',
      role: 'USER',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(result).not.toHaveProperty('password');
  });
});
