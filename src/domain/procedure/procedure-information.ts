import { prefectureHealthRateTenThousandths } from "../premium/prefecture-health-rate";
import { isCalendarDate } from "./is-calendar-date";

export type ProcedureInformationFormat = "text" | "date" | "yen" | "masked";

export type ProcedureInformationDefinition = {
  fieldKey: string;
  label: string;
  format: ProcedureInformationFormat;
  options: readonly string[];
};

export type ProcedureInformationItem = ProcedureInformationDefinition & { value: string | null };

const acquisitionDefinitions: readonly ProcedureInformationDefinition[] = [
  { fieldKey: "displayName", label: "氏名", format: "text", options: [] },
  { fieldKey: "birthDate", label: "生年月日", format: "date", options: [] },
  { fieldKey: "gender", label: "性別", format: "text", options: ["女性", "男性"] },
  { fieldKey: "hiredOn", label: "資格取得年月日", format: "date", options: [] },
  { fieldKey: "monthlyPayYen", label: "報酬月額", format: "yen", options: [] },
  { fieldKey: "employmentType", label: "雇用区分", format: "text", options: [] },
  { fieldKey: "applicableInsurance", label: "加入保険", format: "text", options: [] },
  { fieldKey: "address", label: "住所", format: "text", options: [] },
  { fieldKey: "pensionOrPersonalNumber", label: "基礎年金番号または個人番号", format: "masked", options: [] },
  { fieldKey: "hasDependents", label: "扶養の有無", format: "text", options: ["なし", "あり"] },
];

const acquisitionKind = "social_insurance_acquisition";

export const procedureInformationDefinitions = (kind: string): readonly ProcedureInformationDefinition[] =>
  kind === acquisitionKind ? acquisitionDefinitions : [];

export const procedureDeadlineRule = (kind: string): string | null =>
  kind === acquisitionKind ? "事実発生日から 5 日以内　（健康保険法施行規則第24条）" : null;

const toStoredText = (value: unknown): string | null => {
  if (typeof value === "number") return String(value);
  return typeof value === "string" && value.trim() !== "" ? value : null;
};

const maskIdentifier = (value: string) => `••••${value.slice(-4)}`;

export const listProcedureInformation = (kind: string, values: Readonly<Record<string, unknown>>): ProcedureInformationItem[] => {
  const items: ProcedureInformationItem[] = procedureInformationDefinitions(kind).map((definition) => {
    const stored = toStoredText(values[definition.fieldKey]);
    return { ...definition, value: stored !== null && definition.format === "masked" ? maskIdentifier(stored) : stored };
  });
  if (kind === acquisitionKind && typeof values.prefecture === "string" && !Object.hasOwn(prefectureHealthRateTenThousandths, values.prefecture)) {
    items.push({ fieldKey: "prefecture", label: "都道府県", format: "text", options: [], value: null });
  }
  return items;
};

export const isProcedureInformationAnswer = (fieldKey: string, answer: unknown): boolean => {
  const definition = acquisitionDefinitions.find((candidate) => candidate.fieldKey === fieldKey);
  if (!definition || typeof answer !== "string") return false;
  if (answer === "") return true;
  if (definition.format === "yen") return /^\d+$/.test(answer);
  if (definition.format === "date") return isCalendarDate(answer);
  return fieldKey === "employmentType" || definition.options.length === 0 || definition.options.includes(answer);
};
