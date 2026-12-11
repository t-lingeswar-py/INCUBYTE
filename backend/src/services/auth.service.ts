export type UserRole = 'USER' | 'ADMIN';

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface CreateUserRecord extends Omit<RegisterUserInput, 'password'> {
  password: string;
  role: 'USER';
}

export interface CreatedUser extends Omit<CreateUserRecord, 'password'> {
  id: string;
  createdAt: Date;
  password: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface RegisterUserDependencies {
  users: {
    create(user: CreateUserRecord): Promise<CreatedUser>;
  };
  hashPassword(password: string, rounds: number): Promise<string>;
}

const BCRYPT_ROUNDS = 12;

export async function registerUser(
  input: RegisterUserInput,
  dependencies: RegisterUserDependencies,
): Promise<PublicUser> {
  const passwordHash = await dependencies.hashPassword(input.password, BCRYPT_ROUNDS);
  const user = await dependencies.users.create({
    name: input.name,
    email: input.email,
    password: passwordHash,
    role: 'USER',
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}
