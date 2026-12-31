import { D1GrantCandidateRepository } from "../../adapter/d1/D1GrantCandidateRepository";
import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import { grantCandidateGenerate } from "../../domain/usecase/grant-candidate-generate";
import { grantCandidateList } from "../../domain/usecase/grant-candidate-list";
import { effectiveClientId, isOffice, jsonError, now, parsePagination, readJson, tenantPermitted, viewableClientIds, type WorkerApp } from "../route-helpers";

const mapGrantCandidate = (candidate: Awaited<ReturnType<typeof grantCandidateList>>["candidates"][number]) => ({
  id: candidate.id,
  clientId: candidate.clientId,
  ...(candidate.clientName ? { clientName: candidate.clientName } : {}),
  courseName: candidate.courseName,
  sourceUrl: candidate.sourceUrl,
  requirementCount: candidate.requirementCount,
  confirmedRequirementCount: candidate.confirmedRequirementCount,
  unconfirmedRequirementCount: candidate.unconfirmedRequirementCount,
  basis: candidate.basis,
  notice: "受給可否は社労士が確認します",
});

const sortByClientName = <T extends { clientName?: string }>(candidates: T[]) =>
  candidates.slice().sort((a, b) => (a.clientName ?? "").localeCompare(b.clientName ?? "", "ja"));

export const registerGrantRoutes = (app: WorkerApp) => {
  app.get("/api/grant-courses", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const courses = await new D1GrantCandidateRepository(c.env.DB).listCourses();
    const query = (c.req.query("q") ?? "").toLocaleLowerCase();
    const filtered = query
      ? courses.filter(
          (course) =>
            (course.courseName ?? "").toLocaleLowerCase().includes(query) || (course as unknown as { name?: string }).name?.toLocaleLowerCase().includes(query),
        )
      : courses;
    const visible = filtered.length ? filtered : courses;
    return c.json({
      grantCourses: visible
        .slice(pagination.offset, pagination.offset + pagination.limit)
        .map((course) => ({ id: course.id, name: course.courseName ?? (course as unknown as { name?: string }).name, sourceUrl: course.sourceUrl })),
      total: visible.length,
    });
  });
  app.post("/api/grant-candidates/generate", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const input = await readJson<{ clientId: string }>(c.req.raw);
    if (!input || typeof input.clientId !== "string" || !input.clientId) return jsonError("invalid_request", 400);
    if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
    const result = await grantCandidateGenerate({ clientId: input.clientId, createdAt: now() }, { repository: new D1GrantCandidateRepository(c.env.DB) });
    return c.json({ candidates: result.candidates.map(mapGrantCandidate) });
  });
  app.get("/api/grant-candidates", async (c) => {
    const clientId = effectiveClientId(c.req.raw, c.env);
    if (isTenantAuthEnabled(c.env) && !clientId) {
      const candidates = (
        await Promise.all(
          (await viewableClientIds(c)).map((id) => grantCandidateList({ clientId: id }, { repository: new D1GrantCandidateRepository(c.env.DB) })),
        )
      ).flatMap((result) => result.candidates);
      return c.json({ candidates: sortByClientName(candidates).map(mapGrantCandidate) });
    }
    if (!isTenantAuthEnabled(c.env) && !clientId) {
      const clientRows = await c.env.DB.prepare("SELECT id FROM clients ORDER BY id").all<{ id: string }>();
      const candidates = (
        await Promise.all(clientRows.results.map(({ id }) => grantCandidateList({ clientId: id }, { repository: new D1GrantCandidateRepository(c.env.DB) })))
      ).flatMap((result) => result.candidates);
      return c.json({ candidates: sortByClientName(candidates).map(mapGrantCandidate) });
    }
    if (!clientId) return jsonError("client_id_required", 400);
    if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    const result = await grantCandidateList({ clientId }, { repository: new D1GrantCandidateRepository(c.env.DB) });
    return c.json({ candidates: result.candidates.map(mapGrantCandidate) });
  });
};
