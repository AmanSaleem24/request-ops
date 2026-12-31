"use client";

import { useState } from "react";
import { RequestStatus } from "@/generated/prisma/enums";
import { nextRequestStatus } from "@/lib/status-transition";
import styles from "@/components/prototype.module.css";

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
  const nextDescription = status === RequestStatus.NEW
    ? "Contact the customer before marking the request contacted."
    : blocked
      ? "Assign a provider before marking the request matched."
      : status === RequestStatus.CONTACTED
        ? "Confirm the provider match before updating the request."
        : status === RequestStatus.MATCHED
          ? "Close the request when the service is finished."
          : "No further actions are available.";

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

  return <div className={styles["status-controls"]}>
    <div className={styles["status-next-row"]}>
      <p className={styles["status-next-description"]}>{nextDescription}</p>
      {next && <button type="button" onClick={advance} disabled={pending || blocked} className={`${styles.button} ${styles.primary} ${styles["status-action"]}`}>{pending ? "Saving…" : actions[status as Exclude<RequestStatus, "CLOSED">]}</button>}
    </div>
    {message && <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? styles["error-notice"] : styles.notice}>{message.text}</p>}
  </div>;
}
