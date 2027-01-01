import { shiftCalendarDate } from "./calendar-date-shift";

export function calculateSocialInsuranceLossDate(leaveDate: string): string {
  return shiftCalendarDate(leaveDate, 1);
}

export function calculateSocialInsuranceLossDeadline(leaveDate: string): string {
  return shiftCalendarDate(calculateSocialInsuranceLossDate(leaveDate), 5);
}
