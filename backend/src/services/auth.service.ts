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

export interface CreatedUser extends Omit<CreateUserRecord, 'password' | 'role'> {
  id: string;
  createdAt: Date;
  password: string;
  role: UserRole;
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

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface LoginUserDependencies {
  users: {
    findByEmail(email: string): Promise<CreatedUser | null>;
  };
  comparePassword(password: string, passwordHash: string): Promise<boolean>;
  issueToken(user: Pick<PublicUser, 'id' | 'role'>): string;
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password.');
    this.name = 'InvalidCredentialsError';
  }
}

const BCRYPT_ROUNDS = 12;

function toPublicUser(user: CreatedUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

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

  return toPublicUser(user);
}

export async function loginUser(
  input: LoginUserInput,
  dependencies: LoginUserDependencies,
): Promise<{ user: PublicUser; token: string }> {
  const user = await dependencies.users.findByEmail(input.email);
  if (!user || !(await dependencies.comparePassword(input.password, user.password))) {
    throw new InvalidCredentialsError();
  }

  return {
    user: toPublicUser(user),
    token: dependencies.issueToken({ id: user.id, role: user.role }),
  };
}
