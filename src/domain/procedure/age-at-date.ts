export function ageAtDate(birthDate: string, targetDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;
  const birth = new Date(`${birthDate}T00:00:00.000Z`);
  const target = new Date(`${targetDate}T00:00:00.000Z`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(target.getTime())) return null;
  let age = target.getUTCFullYear() - birth.getUTCFullYear();
  if (target.getUTCMonth() < birth.getUTCMonth() || (target.getUTCMonth() === birth.getUTCMonth() && target.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age >= 0 ? age : null;
}
