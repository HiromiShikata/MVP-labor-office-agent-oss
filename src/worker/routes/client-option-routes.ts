import { D1ClientOptionRepository } from "../../adapter/d1/D1ClientOptionRepository";
import { D1RoleRepository } from "../../adapter/d1/D1RoleRepository";
import { clientOptions } from "../../domain/usecase/client-options";
import { currentUser, jsonError, type WorkerApp } from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

export const registerClientOptionRoutes = (app: WorkerApp) => {
  app.get("/api/organizations/client-options", async (c, next) => {
    if (!isWebScreensEnabled(c.env)) return next();
    const clients = await clientOptions(
      { clients: new D1ClientOptionRepository(c.env.DB), roles: new D1RoleRepository(c.env.DB) },
      currentUser(c),
      "organization-manage",
    );
    return clients ? c.json({ clients }) : jsonError("forbidden", 403);
  });
  app.get("/api/users/assignable-clients", async (c, next) => {
    if (!isWebScreensEnabled(c.env)) return next();
    const clients = await clientOptions(
      { clients: new D1ClientOptionRepository(c.env.DB), roles: new D1RoleRepository(c.env.DB) },
      currentUser(c),
      "user-manage",
    );
    return clients ? c.json({ clients }) : jsonError("forbidden", 403);
  });
};
