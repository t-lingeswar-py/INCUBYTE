import type { CreateUserRecord, CreatedUser } from '../services/auth.service';

interface UserDelegate {
  create(args: { data: CreateUserRecord }): Promise<CreatedUser>;
  findUnique(args: { where: { email: string } }): Promise<CreatedUser | null>;
}

interface UserRepositoryClient {
  user: UserDelegate;
}

export function createUserRepository(client: UserRepositoryClient) {
  return {
    create(user: CreateUserRecord): Promise<CreatedUser> {
      return client.user.create({ data: user });
    },
    findByEmail(email: string): Promise<CreatedUser | null> {
      return client.user.findUnique({ where: { email } });
    },
  };
}
