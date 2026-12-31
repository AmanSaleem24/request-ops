import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { findStaffRequest } from "@/lib/find-staff-request";
import { findEligibleProviders } from "@/lib/find-eligible-providers";
import { getProtectedEligibleProviders, type ProviderOption } from "@/lib/eligible-providers";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";
import { getProtectedRequestDetail } from "@/lib/staff-request-detail";
import RequestDetailView from "./request-detail-view";

export const metadata: Metadata = { title: "Request details | Staff console" };

async function RequestContent({ params }: { params: Promise<{ id: string }> }) {
  let result;
  let providers: ProviderOption[] = [];
  try {
    const { id } = await params;
    result = await getProtectedRequestDetail(id, requireStaff, findStaffRequest);
    if (result.kind === "ok" && result.detail.status !== "CLOSED") {
      providers = await getProtectedEligibleProviders(
        result.detail,
        requireStaff,
        findEligibleProviders,
      );
    }
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return <div className="rounded-xl border border-amber-200 bg-white p-8 shadow-sm"><h2 className="text-xl font-semibold">Staff access denied</h2><p className="mt-2 text-sm text-slate-600">This account has not been approved for the operations console.</p></div>;
    }
    throw error;
  }
  if (result.kind !== "ok") notFound();
  return <RequestDetailView key={result.detail.id} initialDetail={result.detail} providers={providers} />;
}

export default function StaffRequestPage({ params }: PageProps<"/staff/requests/[id]">) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/staff" className="text-sm font-semibold text-emerald-700 underline underline-offset-2">← Back to requests</Link>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Request Intake</p>
        <h1 className="mb-8 mt-3 text-3xl font-semibold text-slate-900">Request details</h1>
        <Suspense fallback={<p role="status" className="text-sm text-slate-600">Loading request details…</p>}>
          <RequestContent params={params} />
        </Suspense>
      </div>
    </main>
  );
}
