export type DateRange = [string, string];

export function readSelectedDate(key: string, today: string): string {
  try {
    const value = window.localStorage.getItem(key);
    return validDate(value) && value <= today ? value : "";
  } catch {
    return "";
  }
}

export function persistSelectedDate(key: string, value: string, today: string): void {
  try {
    if (value === "") window.localStorage.removeItem(key);
    else if (validDate(value) && value <= today) window.localStorage.setItem(key, value);
  } catch {
    // A blocked or full storage must not prevent date selection.
  }
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validDateRange(value: unknown, today: string): value is DateRange {
  return Array.isArray(value)
    && value.length === 2
    && validDate(value[0])
    && validDate(value[1])
    && value[0] <= value[1]
    && value[1] <= today;
}

export function readDateRange(key: string, fallback: DateRange, today: string): DateRange {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return validDateRange(value, today) ? value : fallback;
  } catch {
    // Storage may be blocked by the browser; date selection must still work.
    return fallback;
  }
}

export function persistDateRange(key: string, range: DateRange, today: string): void {
  // Keep the last complete selection while either input is being edited.
  if (!validDateRange(range, today)) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(range));
  } catch {
    // A blocked or full storage must not prevent in-memory date selection.
  }
}
