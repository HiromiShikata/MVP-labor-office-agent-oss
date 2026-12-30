import type { GrantCandidateRepository } from "./adapter-interface/repository/grant-candidate-repository";
export async function grantCandidateGenerate(input: { clientId: string; createdAt: string }, ports: { repository: GrantCandidateRepository }) {
  const courses = await ports.repository.listCourses();
  const facts = await ports.repository.listClientFacts(input.clientId);
  const candidates = courses.flatMap((course) => {
    const confirmed = course.requirements.filter((requirement) => {
      if (requirement.confirmableBy === "employee_records") return facts.employeeFacts.length > 0;
      if (requirement.confirmableBy === "consultation_facts") return facts.consultationFacts.length > 0;
      return false;
    });
    if (!confirmed.length) return [];
    const basis = confirmed.map((requirement) => requirement.requirementText);
    return [
      {
        id: `${input.clientId}:${course.id}`,
        clientId: input.clientId,
        courseId: course.id,
        courseName: course.courseName,
        sourceUrl: course.sourceUrl,
        requirementCount: course.requirements.length,
        confirmedRequirementCount: confirmed.length,
        unconfirmedRequirementCount: course.requirements.length - confirmed.length,
        basis,
        createdAt: input.createdAt,
      },
    ];
  });
  await ports.repository.replaceCandidates(input.clientId, candidates);
  return { outcome: "generated" as const, candidates };
}
