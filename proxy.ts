import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { isProtectedStaffPage } from "@/lib/staff-routes";

export default clerkMiddleware(async (auth, request) => {
  if (isProtectedStaffPage(request.nextUrl.pathname)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/staff/sign-in", request.url));
    }
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
