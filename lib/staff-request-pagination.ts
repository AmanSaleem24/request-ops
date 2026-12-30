export const STAFF_REQUEST_PAGE_SIZE = 20;

export function parseStaffRequestPage(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d{0,3}$/.test(value)) {
    return null;
  }

  const page = Number(value);
  return page <= 1000 ? page : null;
}
