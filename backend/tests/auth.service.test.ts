import { registerUser } from '../src/services/auth.service';

describe('registerUser', () => {
  it('creates a user with the default USER role and a password hash', async () => {
    const user = await registerUser({
      name: 'John',
      email: 'john@example.com',
      password: 'Password123',
    });

    expect(user.role).toBe('USER');
    expect(user.email).toBe('john@example.com');
    expect(user.password).not.toBe('Password123');
  });
});
