export type RequiredEmployeeFields = {
  name: string | null;
  address: string | null;
  employmentType: string | null;
  hiredOn: string | null;
  monthlyPayYen: number | null;
  applicableInsurance: string | null;
  prefecture: string | null;
  ageYears: number | null;
};
type LegacyRequiredEmployeeFields = Omit<RequiredEmployeeFields, "prefecture" | "ageYears">;
export function listMissingRequiredFields(input: RequiredEmployeeFields | LegacyRequiredEmployeeFields): string[] {
  const prefecture = "prefecture" in input ? input.prefecture : null;
  const ageYears = "ageYears" in input ? input.ageYears : null;
  const fields: [keyof RequiredEmployeeFields, boolean][] = [
    ["name", !input.name],
    ["address", !input.address],
    ["employmentType", !input.employmentType],
    ["hiredOn", !input.hiredOn],
    ["monthlyPayYen", input.monthlyPayYen === null || input.monthlyPayYen === undefined],
    ["applicableInsurance", !input.applicableInsurance],
  ];
  if ("prefecture" in input || "ageYears" in input) {
    fields.push(["prefecture", !prefecture], ["ageYears", ageYears === null || ageYears === undefined]);
  }
  return fields.filter(([, missing]) => missing).map(([field]) => field);
}
