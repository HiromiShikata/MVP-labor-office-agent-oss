import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";

export function procedureList(
  input: { clientId: string; status: string | null; kind?: string | null; dueWithin?: string | null; query: string; limit: number; offset: number },
  ports: { repository: ProcedureRepository },
) {
  return ports.repository.list(input.clientId, input.status, input.kind, input.dueWithin).then((procedures) => {
    const query = input.query.toLocaleLowerCase();
    const filtered = query
      ? procedures.filter((procedure) =>
          [procedure.kind, procedure.status, procedure.employeeName ?? ""].some((value) => value.toLocaleLowerCase().includes(query)),
        )
      : procedures;
    return { outcome: "success" as const, procedures: filtered.slice(input.offset, input.offset + input.limit), total: filtered.length };
  });
}
