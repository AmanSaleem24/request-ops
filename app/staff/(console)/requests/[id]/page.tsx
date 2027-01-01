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
import { findRecentDuplicates } from "@/lib/find-recent-duplicates";
import RequestDetailView from "./request-detail-view";
import { DetailContentSkeleton } from "@/components/skeletons";
import styles from "@/components/prototype.module.css";

export const metadata: Metadata = { title: "Request details | Staff console" };

async function RequestContent({ params }: { params: Promise<{ id: string }> }) {
  let result;
  let providers: ProviderOption[] = [];
  try {
    const { id } = await params;
    result = await getProtectedRequestDetail(id, requireStaff, findStaffRequest, findRecentDuplicates);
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
  return <div className={styles["detail-page"]}><Link href="/staff" className={`${styles["back-link"]} ${styles["detail-back-link"]}`}>← Back to requests</Link><RequestDetailView key={result.detail.id} initialDetail={result.detail} providers={providers} /></div>;
}

export default function StaffRequestPage({ params }: PageProps<"/staff/requests/[id]">) {
  return (
    <Suspense fallback={<DetailContentSkeleton />}><RequestContent params={params} /></Suspense>
  );
}
