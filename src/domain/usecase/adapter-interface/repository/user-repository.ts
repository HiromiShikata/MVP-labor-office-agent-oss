import type { User } from "../../../user/user";
export type UserWithPasswordHash = { user: User; passwordHash: string };
export interface UserRepository {
  findByEmail(email: string): Promise<UserWithPasswordHash | null>;
  findById(id: string): Promise<User | null>;
  create(user: User, passwordHash: string): Promise<void>;
  listByTenant(tenantId: string): Promise<User[]>;
  findByIdInTenant(tenantId: string, userId: string): Promise<User | null>;
}
