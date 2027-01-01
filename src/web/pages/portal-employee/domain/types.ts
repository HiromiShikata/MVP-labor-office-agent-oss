export type PortalEmployeeRecord = { id: string; displayName: string; hiredOn: string | null; leftOn: string | null; employmentType: string | null };
export type PortalEmployeeResponse = { employees: PortalEmployeeRecord[]; total: number };
export type PortalEmployeeRegistration = {
  displayName: string;
  hiredOn: string;
  employmentType: string;
  birthDate: string;
  gender: string;
  monthlyPayYen: string;
};
export type PortalEmployeeRetirement = { employeeId: string; leaveDate: string; applicableInsurance: string };
