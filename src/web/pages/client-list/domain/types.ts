export type ClientRecord = { id: string; name: string; prefecture: string; municipality: string; industry: string; employeeBand: string };
export type ClientListResponse = { clients: ClientRecord[]; total: number };
