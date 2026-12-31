import { D1AiUsageRecordRepository } from "../../adapter/d1/D1AiUsageRecordRepository";
import { D1RoleRepository } from "../../adapter/d1/D1RoleRepository";
import { aiUsageRecordList } from "../../domain/usecase/ai-usage-record-list";
import { currentUser, jsonError, operationGrantsFor, viewableOrganizationClientIds, type WorkerApp } from "../route-helpers";

export const registerAiUsageRoutes = (app: WorkerApp) => {
  app.get("/api/ai-usage-records", async (c) => {
    const user = currentUser(c);
    if (!user?.tenantId || user.role === "SuperAdmin") return jsonError("forbidden", 403);
    const grants =
      user.role === "Owner"
        ? []
        : operationGrantsFor(await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id), "ai-usage-record-view");
    if (user.role !== "Owner" && grants.length === 0) return jsonError("forbidden", 403);
    const seesTenant = user.role === "Owner" || grants.some((grant) => grant.visibility === "tenant");
    const result = await aiUsageRecordList(
      {
        tenantId: user.tenantId,
        clientIds: seesTenant ? null : await viewableOrganizationClientIds(c, user),
        limit: c.req.query("limit") === undefined ? 50 : Number(c.req.query("limit")),
        offset: c.req.query("offset") === undefined ? 0 : Number(c.req.query("offset")),
      },
      { repository: new D1AiUsageRecordRepository(c.env.DB) },
    );
    if (!result.ok) return jsonError(result.error, 400);
    return c.json({ aiUsageRecords: result.records });
  });
};
