import { createUserRepository } from '../src/repositories/user.repository';

describe('createUserRepository', () => {
  it('creates users through the database delegate and returns the persisted record', async () => {
    const persistedUser = {
      id: 'user-1',
      name: 'John',
      email: 'john@example.com',
      password: 'bcrypt-hash',
      role: 'USER' as const,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const create = jest.fn().mockResolvedValue(persistedUser);
    const findUnique = jest.fn().mockResolvedValue(persistedUser);
    const repository = createUserRepository({ user: { create, findUnique } });

    await expect(
      repository.create({
        name: 'John',
        email: 'john@example.com',
        password: 'bcrypt-hash',
        role: 'USER',
      }),
    ).resolves.toEqual(persistedUser);

    expect(create).toHaveBeenCalledWith({
      data: {
        name: 'John',
        email: 'john@example.com',
        password: 'bcrypt-hash',
        role: 'USER',
      },
    });
  });

  it('looks up an existing user by its unique email', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const repository = createUserRepository({
      user: {
        create: jest.fn(),
        findUnique,
      },
    });

    await expect(repository.findByEmail('john@example.com')).resolves.toBeNull();
    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'john@example.com' },
    });
  });
});
