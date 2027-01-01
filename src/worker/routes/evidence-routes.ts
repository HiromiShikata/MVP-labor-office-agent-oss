import { D1EvidenceMaterialRepository } from "../../adapter/d1/D1EvidenceMaterialRepository";
import { D1RoleRepository } from "../../adapter/d1/D1RoleRepository";
import { evidenceGet } from "../../domain/usecase/evidence-get";
import { evidenceList } from "../../domain/usecase/evidence-list";
import { evidenceMaterialRegister, parseEvidenceMaterialInput } from "../../domain/usecase/evidence-material-register";
import {
  currentUser,
  evidenceRepository,
  id,
  isOffice,
  jsonError,
  now,
  operationGrantsFor,
  parsePagination,
  readJson,
  tenantPermitted,
  type WorkerApp,
} from "../route-helpers";

const mapEvidence = (item: Awaited<ReturnType<typeof evidenceList>>["evidence"][number]) => item;

export const registerEvidenceRoutes = (app: WorkerApp) => {
  app.post("/api/evidence-materials", async (c) => {
    const user = currentUser(c);
    if (!user?.tenantId || user.role === "SuperAdmin") return jsonError("forbidden", 403);
    const input = parseEvidenceMaterialInput(await readJson<unknown>(c.req.raw));
    if (!input) return jsonError("invalid_request", 400);
    const permitted =
      input.clientId === null
        ? user.role === "Owner" ||
          operationGrantsFor(await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id), "evidence-register").some(
            (grant) => grant.visibility === "tenant",
          )
        : await tenantPermitted(c, input.clientId);
    if (!permitted) return jsonError("forbidden", 403);
    const { tenantId: _tenantId, ...evidenceMaterial } = await evidenceMaterialRegister(
      { ...input, tenantId: user.tenantId, registeredBy: user.id },
      { repository: new D1EvidenceMaterialRepository(c.env.DB), createId: id, timestamp: now() },
    );
    return c.json({ evidenceMaterial }, 201);
  });
  app.get("/api/evidence", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const kind = c.req.query("kind");
    if (kind && kind !== "law" && kind !== "guidance") return jsonError("invalid_kind", 400);
    const result = await evidenceList(
      { query: c.req.query("q") ?? "", kind: kind ? (kind as "law" | "guidance") : null, ...pagination },
      { repository: evidenceRepository(c.env) },
    );
    return c.json({ evidence: result.evidence.map(mapEvidence), total: result.total });
  });
  app.get("/api/evidence/:id", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const result = await evidenceGet({ id: c.req.param("id") }, { repository: evidenceRepository(c.env) });
    if (result.outcome === "not_found") return jsonError("evidence_not_found", 404);
    return c.json({ evidence: mapEvidence(result.evidence) });
  });
};
