import type { GrantCandidateRecord, GrantCandidateRepository, GrantCourse } from "../../domain/usecase/adapter-interface/repository/grant-candidate-repository";

export class D1GrantCandidateRepository implements GrantCandidateRepository {
  constructor(private readonly db: D1Database) {}
  async listCourses(): Promise<GrantCourse[]> {
    const courses = await this.db
      .prepare("SELECT id,course_name,source_url FROM grant_courses ORDER BY id")
      .all<{ id: string; course_name: string; source_url: string }>();
    const requirements = await this.db.prepare("SELECT course_id,requirement_text,confirmable_by FROM grant_course_requirements ORDER BY course_id").all<{
      course_id: string;
      requirement_text: string;
      confirmable_by: string;
    }>();
    return courses.results.map((course) => ({
      id: course.id,
      courseName: course.course_name ?? (course as unknown as { name?: string }).name ?? "",
      sourceUrl: course.source_url,
      requirements: requirements.results
        .filter((requirement) => requirement.course_id === course.id)
        .map((requirement) => ({
          courseId: requirement.course_id,
          requirementText: requirement.requirement_text,
          confirmableBy: requirement.confirmable_by,
        })),
    }));
  }
  async listClientFacts(clientId: string) {
    const employees = await this.db
      .prepare("SELECT employment_type,social_insurance,employment_insurance FROM employees WHERE client_id=?")
      .bind(clientId)
      .all<{
        employment_type: string | null;
        social_insurance: number;
        employment_insurance: number;
      }>();
    const consultations = await this.db.prepare("SELECT subject FROM consultations WHERE client_id=?").bind(clientId).all<{ subject: string }>();
    return {
      employeeFacts: employees.results
        .flatMap((employee) => [employee.employment_insurance ? "雇用保険の適用事業所であること" : "", employee.employment_type ?? ""])
        .filter(Boolean),
      consultationFacts: consultations.results.map((consultation) => consultation.subject),
    };
  }
  async replaceCandidates(clientId: string, candidates: Array<Omit<GrantCandidateRecord, "id"> & { id: string; createdAt: string }>) {
    await this.db.prepare("DELETE FROM grant_candidates WHERE client_id=?").bind(clientId).run();
    for (const candidate of candidates) {
      await this.db
        .prepare(
          "INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(
          candidate.id,
          clientId,
          candidate.courseId,
          candidate.confirmedRequirementCount,
          candidate.unconfirmedRequirementCount,
          JSON.stringify(candidate.basis),
          candidate.createdAt,
        )
        .run();
    }
  }
  async listCandidates(clientId: string) {
    const rows = await this.db
      .prepare(
        "SELECT grant_candidates.id,grant_candidates.client_id,grant_candidates.course_id,grant_courses.course_name,grant_courses.source_url,grant_candidates.confirmed_requirement_count,grant_candidates.unconfirmed_requirement_count,grant_candidates.basis_json,clients.name AS client_name FROM grant_candidates JOIN grant_courses ON grant_courses.id=grant_candidates.course_id JOIN clients ON clients.id=grant_candidates.client_id WHERE grant_candidates.client_id=? ORDER BY grant_candidates.created_at,grant_candidates.id",
      )
      .bind(clientId)
      .all<{
        id: string;
        client_id: string;
        course_id: string;
        course_name: string;
        source_url: string;
        confirmed_requirement_count: number;
        unconfirmed_requirement_count: number;
        basis_json: string;
        client_name: string;
      }>();
    return rows.results.map((row) => ({
      id: row.id,
      clientId: row.client_id,
      clientName: row.client_name,
      courseId: row.course_id,
      courseName: row.course_name,
      sourceUrl: row.source_url,
      requirementCount: row.confirmed_requirement_count + row.unconfirmed_requirement_count,
      confirmedRequirementCount: row.confirmed_requirement_count,
      unconfirmedRequirementCount: row.unconfirmed_requirement_count,
      basis: JSON.parse(row.basis_json) as string[],
    }));
  }
}
