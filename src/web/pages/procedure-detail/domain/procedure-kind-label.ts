const procedureKindLabels: Record<string, string> = {
  social_insurance_acquisition: "健康保険・厚生年金 資格取得届",
  social_insurance_loss: "健康保険・厚生年金 資格喪失届",
  employment_insurance_acquisition: "雇用保険 資格取得届",
};

export const procedureKindLabel = (kind: string) => procedureKindLabels[kind] ?? kind;

export const procedureKindShortLabel = (kind: string) => procedureKindLabel(kind).split(" ").at(-1) ?? kind;
