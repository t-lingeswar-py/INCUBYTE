import { InvalidCredentialsError, loginUser } from '../src/services/auth.service';

describe('loginUser', () => {
  const user = {
    id: 'user-1',
    name: 'John',
    email: 'john@example.com',
    password: 'stored-hash',
    role: 'USER' as const,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('verifies the password, issues a token, and returns a safe user', async () => {
    const findByEmail = jest.fn().mockResolvedValue(user);
    const comparePassword = jest.fn().mockResolvedValue(true);
    const issueToken = jest.fn().mockReturnValue('signed-token');

    await expect(
      loginUser(
        { email: user.email, password: 'Password123' },
        { users: { findByEmail }, comparePassword, issueToken },
      ),
    ).resolves.toEqual({
      token: 'signed-token',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });

    expect(comparePassword).toHaveBeenCalledWith('Password123', 'stored-hash');
    expect(issueToken).toHaveBeenCalledWith({ id: user.id, role: user.role });
  });

  it('uses the same invalid-credentials error for unknown email and wrong password', async () => {
    const comparePassword = jest.fn().mockResolvedValue(false);
    const issueToken = jest.fn();
    const dependencies = {
      users: { findByEmail: jest.fn().mockResolvedValue(null) },
      comparePassword,
      issueToken,
    };

    await expect(
      loginUser({ email: 'missing@example.com', password: 'Password123' }, dependencies),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(comparePassword).not.toHaveBeenCalled();
    expect(issueToken).not.toHaveBeenCalled();

    dependencies.users.findByEmail.mockResolvedValue(user);
    await expect(
      loginUser({ email: user.email, password: 'WrongPassword1' }, dependencies),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(issueToken).not.toHaveBeenCalled();
  });
});
