export type GrantCourseRequirement = { courseId: string; requirementText: string; confirmableBy: string };
export type GrantCourse = { id: string; courseName: string; sourceUrl: string; requirements: GrantCourseRequirement[] };
export type GrantCandidateRecord = {
  id: string;
  clientId: string;
  clientName?: string;
  courseId: string;
  courseName: string;
  sourceUrl: string;
  requirementCount: number;
  confirmedRequirementCount: number;
  unconfirmedRequirementCount: number;
  basis: string[];
};
export type GrantCandidateRepository = {
  listCourses(): Promise<GrantCourse[]>;
  listClientFacts(clientId: string): Promise<{ employeeFacts: string[]; consultationFacts: string[] }>;
  replaceCandidates(clientId: string, candidates: Array<Omit<GrantCandidateRecord, "id"> & { id: string; createdAt: string }>): Promise<void>;
  listCandidates(clientId: string): Promise<GrantCandidateRecord[]>;
};
