import { shiftCalendarDate } from "./calendar-date-shift";

export function calculateSocialInsuranceAcquisitionDeadline(hiredOn: string): string {
  return shiftCalendarDate(hiredOn, 5);
}
