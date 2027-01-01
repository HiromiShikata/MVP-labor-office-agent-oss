import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { Pagination, StateMessage } from "../../../shared";
import type { ClientRecord } from "../../domain/types";
export function ClientListView({
  records,
  offset,
  limit,
  total,
  onOffsetChange,
  onRegister,
  showRegistration,
}: {
  records: ClientRecord[];
  query: string;
  onQueryChange: (value: string) => void;
  offset: number;
  limit: number;
  total: number;
  onOffsetChange: (value: number) => void;
  onRegister: (record: Omit<ClientRecord, "id">) => Promise<void>;
  showRegistration: boolean;
}) {
  return (
    <>
      <div className="flex items-end justify-between">{showRegistration ? <ClientRegisterForm onRegister={onRegister} /> : null}</div>
      {records.length === 0 ? (
        <StateMessage state="empty-state">顧問先はありません。最初の顧問先を登録してください</StateMessage>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
            <table className="w-full text-left text-sm leading-5">
              <thead>
                <tr className="border-b border-slate-300">
                  <th className="h-10 px-2 font-medium">顧問先</th>
                  <th className="h-10 px-2 font-medium">所在地</th>
                  <th className="hidden h-10 px-2 font-medium md:table-cell">業種</th>
                  <th className="h-10 px-2 font-medium">従業員</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr data-testid="row" className="border-b border-slate-300 last:border-0" key={record.id}>
                    <td className="p-2">
                      <a className="underline" href={`/admin/clients/${record.id}`}>
                        {record.name}
                      </a>
                    </td>
                    <td className="p-2">{record.municipality}</td>
                    <td className="hidden p-2 md:table-cell">{record.industry}</td>
                    <td className="p-2">{record.employeeBand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination offset={offset} limit={limit} total={total} onChange={onOffsetChange} />
        </>
      )}
    </>
  );
}
function ClientRegisterForm({ onRegister }: { onRegister: (record: Omit<ClientRecord, "id">) => Promise<void> }) {
  const [record, setRecord] = React.useState<Omit<ClientRecord, "id">>({ name: "", prefecture: "", municipality: "", industry: "", employeeBand: "" });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (record.name.trim()) {
          void onRegister(record).then(() => setRecord({ name: "", prefecture: "", municipality: "", industry: "", employeeBand: "" }));
        }
      }}
      className="grid grid-cols-2 gap-2"
    >
      <Input aria-label="顧問先名" value={record.name} onChange={(event) => setRecord({ ...record, name: event.target.value })} placeholder="顧問先名" />
      <Input aria-label="都道府県" value={record.prefecture} onChange={(event) => setRecord({ ...record, prefecture: event.target.value })} />
      <Input aria-label="市区町村" value={record.municipality} onChange={(event) => setRecord({ ...record, municipality: event.target.value })} />
      <Input aria-label="業種" value={record.industry} onChange={(event) => setRecord({ ...record, industry: event.target.value })} />
      <Input aria-label="従業員規模" value={record.employeeBand} onChange={(event) => setRecord({ ...record, employeeBand: event.target.value })} />
      <Button type="submit">顧問先を登録</Button>
    </form>
  );
}

import * as React from "react";
