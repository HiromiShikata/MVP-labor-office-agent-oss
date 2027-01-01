export type GrantCandidateRecord = {
  id: string;
  clientId: string;
  clientName: string | null;
  courseName: string;
  sourceUrl: string;
  requirementCount: number;
  confirmedRequirementCount: number;
  unconfirmedRequirementCount: number;
  basis: string[];
  notice?: string;
};
export type GrantCourseRecord = { id: string; name: string; sourceUrl: string };
