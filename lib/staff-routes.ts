export function isProtectedStaffPage(pathname: string): boolean {
  const isStaffPage = pathname === "/staff" || pathname.startsWith("/staff/");
  const isSignIn =
    pathname === "/staff/sign-in" || pathname.startsWith("/staff/sign-in/");
  return isStaffPage && !isSignIn;
}
