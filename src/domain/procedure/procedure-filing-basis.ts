export type ProcedureFilingBasis = { deadlineRule: string; articles: Array<{ lawTitle: string; locator: string }> };

const procedureFilingBases: Record<string, ProcedureFilingBasis> = {
  social_insurance_acquisition: {
    deadlineRule: "事実発生から5日以内",
    articles: [
      { lawTitle: "健康保険法施行規則", locator: "第24条" },
      { lawTitle: "厚生年金保険法施行規則", locator: "第15条" },
    ],
  },
  social_insurance_loss: {
    deadlineRule: "事実発生から5日以内",
    articles: [{ lawTitle: "健康保険法施行規則", locator: "第29条" }],
  },
};

export const findProcedureFilingBasis = (kind: string): ProcedureFilingBasis | null => procedureFilingBases[kind] ?? null;
