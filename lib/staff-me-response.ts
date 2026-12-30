import {
  StaffAuthorizationError,
  type StaffProfile,
} from "./staff-authorization.ts";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function staffMeResponse(
  getStaff: () => Promise<StaffProfile>,
): Promise<Response> {
  try {
    const staff = await getStaff();
    return Response.json({ staff }, { headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers: noStoreHeaders },
      );
    }

    console.error("Staff profile lookup failed", error);
    return Response.json(
      {
        error: {
          code: "SERVER_ERROR",
          message: "Unable to load staff profile.",
        },
      },
      { status: 500, headers: noStoreHeaders },
    );
  }
}
