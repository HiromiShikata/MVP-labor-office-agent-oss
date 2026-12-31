export type StatutoryTermGlossaryEntry = {
  colloquialTerms: readonly string[];
  statutoryTerm: string;
};

/** Common vocabulary substitutions between everyday labor questions and statutes. */
export const STATUTORY_TERM_GLOSSARY: readonly StatutoryTermGlossaryEntry[] = [
  { colloquialTerms: ["スタッフ", "社員", "従業員", "パート", "アルバイト", "契約社員"], statutoryTerm: "労働者" },
  { colloquialTerms: ["残業"], statutoryTerm: "時間外労働" },
  { colloquialTerms: ["有給", "有休"], statutoryTerm: "年次有給休暇" },
  { colloquialTerms: ["給料", "給与", "年俸", "お給料"], statutoryTerm: "賃金" },
  { colloquialTerms: ["派遣"], statutoryTerm: "労働者派遣" },
  { colloquialTerms: ["前借り", "前借"], statutoryTerm: "前借金" },
  { colloquialTerms: ["子役"], statutoryTerm: "児童" },
  { colloquialTerms: ["海外出身", "外国人", "外国籍"], statutoryTerm: "国籍" },
  { colloquialTerms: ["海外出身"], statutoryTerm: "適用" },
  { colloquialTerms: ["夜勤", "深夜勤務", "深夜労働"], statutoryTerm: "深夜業" },
  { colloquialTerms: ["クビ", "首"], statutoryTerm: "解雇" },
  { colloquialTerms: ["休み"], statutoryTerm: "休日" },
  { colloquialTerms: ["昼休み"], statutoryTerm: "休憩時間" },
  { colloquialTerms: ["残業代", "未払い残業", "賃金不払残業"], statutoryTerm: "時間外労働" },
  { colloquialTerms: ["賃金不払残業"], statutoryTerm: "割増賃金" },
  { colloquialTerms: ["年休"], statutoryTerm: "年次有給休暇" },
  { colloquialTerms: ["現物", "会社製品"], statutoryTerm: "通貨" },
  { colloquialTerms: ["休業分", "休ませ"], statutoryTerm: "休業手当" },
  { colloquialTerms: ["会社都合"], statutoryTerm: "使用者の責に帰すべき事由" },
  { colloquialTerms: ["求人票"], statutoryTerm: "労働条件" },
  { colloquialTerms: ["掲載", "採用後の条件"], statutoryTerm: "明示" },
  { colloquialTerms: ["不良品", "支払わせる"], statutoryTerm: "賠償予定" },
  { colloquialTerms: ["不良品"], statutoryTerm: "違約金" },
  { colloquialTerms: ["法定労働時間"], statutoryTerm: "労働時間" },
  { colloquialTerms: ["雇う"], statutoryTerm: "使用" },
  { colloquialTerms: ["振替休日", "代休"], statutoryTerm: "休日" },
  { colloquialTerms: ["振替休日"], statutoryTerm: "休日労働" },
  { colloquialTerms: ["認められ"], statutoryTerm: "協定" },
  { colloquialTerms: ["前借り", "前借"], statutoryTerm: "非常時払" },
  { colloquialTerms: ["振り込", "銀行口座"], statutoryTerm: "賃金の支払" },
  { colloquialTerms: ["個別の同意"], statutoryTerm: "労働者の同意" },
  { colloquialTerms: ["引き下げ"], statutoryTerm: "減額" },
  { colloquialTerms: ["給与の一部", "一方的に給与を引き下げ"], statutoryTerm: "全額" },
  { colloquialTerms: ["時間単位"], statutoryTerm: "時間単位年休" },
  { colloquialTerms: ["育休"], statutoryTerm: "育児休業" },
  { colloquialTerms: ["産休"], statutoryTerm: "産前産後の休業" },
];

export function expandWithStatutoryTerms(text: string): string {
  const normalized = text.normalize("NFKC");
  const expansions = STATUTORY_TERM_GLOSSARY.filter((entry) => entry.colloquialTerms.some((term) => normalized.includes(term))).map(
    (entry) => entry.statutoryTerm,
  );
  return expansions.length ? `${expansions.join(" ")} ${normalized}` : normalized;
}
