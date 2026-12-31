"use client";

import { useState } from "react";
import { RequestStatus } from "@/generated/prisma/enums";
import { nextRequestStatus } from "@/lib/status-transition";

const steps = [RequestStatus.NEW, RequestStatus.CONTACTED, RequestStatus.MATCHED, RequestStatus.CLOSED];
const labels: Record<RequestStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  MATCHED: "Matched",
  CLOSED: "Closed",
};
const actions: Record<Exclude<RequestStatus, "CLOSED">, string> = {
  NEW: "Mark as contacted",
  CONTACTED: "Mark as matched",
  MATCHED: "Close request",
};

export default function StatusControls({ requestId, status, hasProvider, onStatusChanged, onRefresh }: {
  requestId: string;
  status: RequestStatus;
  hasProvider: boolean;
  onStatusChanged: (status: RequestStatus, updatedAt: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const next = nextRequestStatus[status];
  const blocked = status === RequestStatus.CONTACTED && !hasProvider;
  const currentIndex = steps.indexOf(status);

  async function advance() {
    if (!next || pending || blocked) return;
    if (next === RequestStatus.CLOSED && !window.confirm("Close this request? This action cannot be undone.")) return;

    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/staff/requests/${requestId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const body: { status?: RequestStatus; updatedAt?: string; error?: { message?: string } } = await response.json();
      if (!response.ok) {
        setMessage({ kind: "error", text: response.status === 409
          ? `${body.error?.message ?? "Request changed."} Refreshing the latest details.`
          : body.error?.message ?? "Unable to change request status." });
        if (response.status === 409) {
          try { await onRefresh(); }
          catch { setMessage({ kind: "error", text: "Request changed, but details could not reload. Refresh the page." }); }
        }
        return;
      }
      if (body.status !== next || !body.updatedAt) throw new Error("Unexpected status response");
      setMessage({ kind: "success", text: `Status changed to ${labels[next]}.` });
      try { await onStatusChanged(body.status, body.updatedAt); }
      catch { setMessage({ kind: "error", text: "Status saved, but details could not reload. Refresh the page." }); }
    } catch {
      setMessage({ kind: "error", text: "Unable to change request status. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="progress-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="progress-heading" className="text-xl font-semibold text-slate-900">Request progress</h2>
        <p className="text-sm font-medium text-slate-700">Current: {labels[status]}</p>
      </div>
      <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Request status progression">
        {steps.map((step, index) => (
          <li key={step} aria-current={step === status ? "step" : undefined}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${index === currentIndex
              ? "border-emerald-400 bg-emerald-50 text-emerald-900"
              : index < currentIndex ? "border-slate-200 bg-slate-50 text-slate-700"
                : "border-slate-200 text-slate-500"}`}>
            <span className="mr-2 text-xs" aria-hidden="true">{index < currentIndex ? "✓" : index + 1}</span>{labels[step]}
          </li>
        ))}
      </ol>
      {next ? (
        <div className="mt-5">
          <button type="button" onClick={advance} disabled={pending || blocked}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
            {pending ? "Saving…" : actions[status as Exclude<RequestStatus, "CLOSED">]}
          </button>
          {blocked && <p className="mt-2 text-sm text-slate-600">Assign a provider before marking this request as matched.</p>}
        </div>
      ) : <p className="mt-4 text-sm text-slate-600">Completed. This request is read-only.</p>}
      {message && <p role={message.kind === "error" ? "alert" : "status"} className={`mt-3 text-sm ${message.kind === "error" ? "text-rose-700" : "text-emerald-700"}`}>{message.text}</p>}
    </section>
  );
}
