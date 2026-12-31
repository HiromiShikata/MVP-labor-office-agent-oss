import type { Context } from "hono";
import { WebCryptoInitialPasswordGenerator } from "../adapter/crypto/WebCryptoInitialPasswordGenerator";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { D1ImportRepository } from "../adapter/d1/D1ImportRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { importUsers } from "../domain/usecase/user-import";
import type { User } from "../domain/user/user";
import { importResponse, readImportBody } from "./import-request";

type HandlerContext = Context<{ Bindings: { DB: D1Database }; Variables: { user: User | null } }>;

export const userImportHandler = async (c: HandlerContext) => {
  const body = await readImportBody(c);
  if (!body) return c.json({ error: "invalid_body" }, 400);
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const roleRepository = new D1RoleRepository(c.env.DB);
  const result = await importUsers(
    {
      userRepository: new D1UserRepository(c.env.DB),
      roleRepository,
      importRepository: new D1ImportRepository(c.env.DB),
      passwordHasher: new WebCryptoPasswordHasher(),
      initialPasswordGenerator: new WebCryptoInitialPasswordGenerator(),
    },
    {
      actor,
      actorScopes: actor.tenantId ? await roleRepository.listScopesForUser(actor.tenantId, actor.id) : [],
      actorOperations: actor.tenantId ? await roleRepository.listOperationsForUser(actor.tenantId, actor.id) : [],
      csv: body.csv,
      confirm: body.confirm,
    },
    new Date().toISOString(),
    () => crypto.randomUUID(),
  );
  return importResponse(c, result);
};
