import { employeeList } from "../../domain/usecase/employee-list";
import { employeeRepository, jsonError, ownClientIdOf, parsePagination, principal, tenantPermitted, viewableClientIds, type WorkerApp } from "../route-helpers";

const mapEmployee = (item: Awaited<ReturnType<typeof employeeList>>["employees"][number]) => ({
  id: item.id,
  clientId: item.clientId,
  displayName: item.displayName,
  hiredOn: item.hiredOn,
  leftOn: item.leftOn,
  employmentType: item.employmentType,
});

export const registerEmployeeRoutes = (app: WorkerApp) => {
  app.get("/api/employees", async (c) => {
    const clientId = c.req.query("clientId") ?? ownClientIdOf(c);
    if (!clientId && c.get("user")) {
      const result = await employeeList(await viewableClientIds(c), { repository: employeeRepository(c.env) });
      return c.json({ employees: result.employees.map(mapEmployee), total: result.total });
    }
    if (!clientId) return jsonError("client_id_required", 400);
    if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const order = principal(c.req.raw, c.env)?.role === "client" ? "registered" : "name";
    const result = await employeeList({ clientId, query: c.req.query("q") ?? "", order, ...pagination }, { repository: employeeRepository(c.env) });
    return c.json({ employees: result.employees.map(mapEmployee), total: result.total });
  });
};
