import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Staff sign in" };

async function SignInContent() {
  const { userId } = await auth();
  if (userId) redirect("/staff");

  return (
    <SignIn
      path="/staff/sign-in"
      routing="path"
      forceRedirectUrl="/staff"
    />
  );
}

export default function StaffSignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-slate-50 px-4 py-12">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
          Request Intake
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">
          Staff sign in
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Approved team members only.
        </p>
      </div>
      <Suspense
        fallback={<p className="text-sm text-slate-600">Loading sign in…</p>}
      >
        <SignInContent />
      </Suspense>
    </main>
  );
}
