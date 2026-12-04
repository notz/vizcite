/** Pure next-run computation for audit schedules (UTC). Kept free of server imports so it is unit-testable. */
export type ScheduleFrequency = "weekly" | "monthly";

/** Next slot strictly after `after`: weekly = every `weekday` at `hour`:00 UTC; monthly = the first such weekday of a month. */
export function nextSlot(frequency: ScheduleFrequency, weekday: number, hour: number, after: Date): Date {
  for (let i = 0; i < 400; i++) {
    const day = new Date(Date.UTC(after.getUTCFullYear(), after.getUTCMonth(), after.getUTCDate() + i, hour));
    if (day.getUTCDay() !== weekday) continue;
    if (frequency === "monthly" && day.getUTCDate() > 7) continue;
    if (day > after) return day;
  }
  throw new Error("Could not compute the next audit run.");
}
