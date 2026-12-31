import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Select } from "../../../../components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { Pagination, StateMessage } from "../../../shared";
import type { PortalEmployeeRecord, PortalEmployeeRegistration, PortalEmployeeRetirement } from "../../domain/types";

const headClassName = "py-2.5!";
const fieldClassName = "mt-1 block h-8 w-full bg-white py-0!";
const primaryButtonClassName = "h-8 border border-slate-300 px-2.5! py-0! text-sm font-semibold";

export function PortalEmployeeView({
  records,
  offset,
  total,
  onOffsetChange,
}: {
  records: PortalEmployeeRecord[];
  offset: number;
  total: number;
  onOffsetChange: (value: number) => void;
}) {
  return (
    <>
      {records.length === 0 ? (
        <StateMessage state="empty-state">従業員はありません。最初の従業員を登録してください</StateMessage>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
          <Table className="leading-5">
            <TableHeader>
              <TableRow className="border-b border-slate-300">
                <TableHead className={headClassName}>氏名</TableHead>
                <TableHead className={headClassName}>入社日</TableHead>
                <TableHead className={headClassName}>雇用区分</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => (
                <TableRow data-testid="row" className="border-b border-slate-300 last:border-b-0" key={record.id}>
                  <TableCell>{record.displayName}</TableCell>
                  <TableCell>{record.hiredOn?.replaceAll("-", "/")}</TableCell>
                  <TableCell>{record.employmentType}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {records.length > 0 ? <Pagination offset={offset} limit={50} total={total} onChange={onOffsetChange} /> : null}
    </>
  );
}

export function PortalEmployeeForm({
  onSubmit,
  onCancel,
  consentField,
  disabled = false,
}: {
  onSubmit: (registration: PortalEmployeeRegistration, consented: boolean) => void;
  onCancel: () => void;
  consentField: ReactNode;
  disabled?: boolean;
}) {
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const value = (name: string) => formData.get(name)?.toString().trim() ?? "";
        onSubmit(
          {
            displayName: value("displayName"),
            hiredOn: value("hiredOn"),
            employmentType: value("employmentType"),
            birthDate: value("birthDate"),
            gender: value("gender"),
            monthlyPayYen: value("monthlyPayYen"),
          },
          formData.get("consent") === "on",
        );
      }}
    >
      <Card className="mb-6 rounded-xl! border-0! shadow-none! ring-1 ring-slate-200">
        <h2 className="mb-4 text-base font-semibold">入社する従業員</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block" htmlFor="employee-name">
            氏名
            <Input id="employee-name" aria-label="氏名" name="displayName" className={fieldClassName} />
          </label>
          <label className="block" htmlFor="employee-hired-on">
            入社日
            <Input id="employee-hired-on" aria-label="入社日" name="hiredOn" placeholder="YYYY-MM-DD" className={fieldClassName} />
          </label>
          <label className="block" htmlFor="employee-employment-type">
            雇用区分
            <Select id="employee-employment-type" name="employmentType" className={fieldClassName}>
              <option>正社員</option>
              <option>契約社員</option>
              <option>パート</option>
              <option>アルバイト</option>
            </Select>
          </label>
          <label className="block" htmlFor="employee-birth-date">
            生年月日
            <Input id="employee-birth-date" name="birthDate" type="date" className={fieldClassName} />
          </label>
          <label className="block" htmlFor="employee-gender">
            性別
            <Select id="employee-gender" name="gender" className={fieldClassName}>
              <option value="">選択してください</option>
              <option>女性</option>
              <option>男性</option>
            </Select>
          </label>
          <label className="block" htmlFor="employee-monthly-pay">
            報酬月額（円）
            <Input id="employee-monthly-pay" name="monthlyPayYen" inputMode="numeric" className={fieldClassName} />
          </label>
        </div>
        {consentField}
        <div className="mt-4 flex gap-2">
          <Button className={primaryButtonClassName} type="submit" disabled={disabled}>
            入社を登録
          </Button>
          <Button variant="outline" className="h-8 text-sm" type="button" onClick={onCancel}>
            キャンセル
          </Button>
        </div>
      </Card>
    </form>
  );
}

export function PortalEmployeeRetirementForm({
  employees,
  onSubmit,
  onCancel,
  consentField,
  disabled = false,
}: {
  employees: PortalEmployeeRecord[];
  onSubmit: (retirement: PortalEmployeeRetirement, consented: boolean) => void;
  onCancel: () => void;
  consentField: ReactNode;
  disabled?: boolean;
}) {
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const value = (name: string) => formData.get(name)?.toString().trim() ?? "";
        onSubmit(
          { employeeId: value("employeeId"), leaveDate: value("leaveDate"), applicableInsurance: value("applicableInsurance") },
          formData.get("consent") === "on",
        );
      }}
    >
      <Card className="mb-6 rounded-xl! border-0! shadow-none! ring-1 ring-slate-200">
        <h2 className="mb-4 text-base font-semibold">退社する従業員</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="block" htmlFor="retirement-employee">
            従業員
            <Select id="retirement-employee" name="employeeId" className={fieldClassName}>
              <option value="">選択してください</option>
              {employees
                .filter((employee) => !employee.leftOn)
                .map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.displayName}
                  </option>
                ))}
            </Select>
          </label>
          <label className="block" htmlFor="retirement-date">
            退社日
            <Input id="retirement-date" name="leaveDate" type="date" className={fieldClassName} />
          </label>
          <label className="block" htmlFor="retirement-insurance">
            加入保険
            <Select id="retirement-insurance" name="applicableInsurance" className={fieldClassName}>
              <option>健康保険・厚生年金保険・雇用保険</option>
              <option>雇用保険</option>
              <option>なし</option>
            </Select>
          </label>
        </div>
        {consentField}
        <div className="mt-4 flex gap-2">
          <Button className={primaryButtonClassName} type="submit" disabled={disabled}>
            退社を登録
          </Button>
          <Button variant="outline" className="h-8 text-sm" type="button" onClick={onCancel}>
            キャンセル
          </Button>
        </div>
      </Card>
    </form>
  );
}
