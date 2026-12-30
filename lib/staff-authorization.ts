export type StaffProfile = {
  id: string;
  email: string;
};

type StaffRecord = StaffProfile & { isActive: boolean };
type FindStaff = (clerkUserId: string) => Promise<StaffRecord | null>;

export class StaffAuthorizationError extends Error {
  readonly status: 401 | 403;
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";

  constructor(code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(
      code === "UNAUTHENTICATED" ? "Sign in required." : "Staff access denied.",
    );
    this.name = "StaffAuthorizationError";
    this.code = code;
    this.status = code === "UNAUTHENTICATED" ? 401 : 403;
  }
}

export async function authorizeStaff(
  verifiedClerkUserId: string | null | undefined,
  findStaff: FindStaff,
): Promise<StaffProfile> {
  if (!verifiedClerkUserId) {
    throw new StaffAuthorizationError("UNAUTHENTICATED");
  }

  const staff = await findStaff(verifiedClerkUserId);
  if (!staff?.isActive) {
    throw new StaffAuthorizationError("FORBIDDEN");
  }

  return { id: staff.id, email: staff.email };
}
