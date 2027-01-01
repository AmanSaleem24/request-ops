"use client";

import { useState, type FormEvent } from "react";
import { alternativeProviders, recommendationReason } from "@/lib/eligible-providers";
import type { ProviderOption } from "@/lib/eligible-providers";
import styles from "@/components/prototype.module.css";

type Props = {
  requestId: string;
  currentProviderId: string | null;
  serviceType: string;
  city: string;
  area: string;
  language: string;
  closed: boolean;
  providers: ProviderOption[];
  onRefresh: () => Promise<void>;
};

function label(value: string): string {
  if (value === "AC_REPAIR") return "AC Repair";
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AssignmentForm({ requestId, currentProviderId, serviceType, city, area, language, closed, providers, onRefresh }: Props) {
  const [providerId, setProviderId] = useState("");
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const choices = alternativeProviders(providers, currentProviderId);
  const validationError = message?.kind === "error" && !providerId;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!providerId) {
      setMessage({ kind: "error", text: "Choose a provider first." });
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/staff/requests/${requestId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      const body: { error?: { message?: string } } = await response.json();
      if (!response.ok) {
        setMessage({ kind: "error", text: body.error?.message ?? "Unable to assign provider." });
        if (response.status === 409) {
          try { await onRefresh(); }
          catch { setMessage({ kind: "error", text: "Assignment changed, but details could not reload. Refresh the page." }); }
        }
        return;
      }
      setProviderId("");
      setEditing(false);
      setMessage({ kind: "success", text: currentProviderId ? "Provider changed." : "Provider assigned." });
      try { await onRefresh(); }
      catch { setMessage({ kind: "error", text: "Provider saved, but details could not reload. Refresh the page." }); }
    } catch {
      setMessage({ kind: "error", text: "Unable to assign provider. Please try again." });
    } finally {
      setPending(false);
    }
  }

  const feedback = message && <p id={validationError ? "provider-error" : undefined} role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? styles["error-notice"] : styles.notice}>{message.text}</p>;
  if (closed) return feedback;
  if (choices.length === 0) return <><p className={styles["manage-provider-note"]}>{currentProviderId ? "No other active providers are available for this service." : "No active providers are available for this service."}</p>{feedback}</>;

  const showForm = !currentProviderId || editing;
  return <div className={styles["assignment-control"]}>
    {currentProviderId && <button type="button" className={styles["provider-change"]} aria-expanded={editing} onClick={() => { setEditing(!editing); setProviderId(""); setMessage(null); }} disabled={pending}>{editing ? "Cancel change" : "Change provider"}</button>}
    {showForm && <form className={styles["assignment-form"]} onSubmit={submit} noValidate aria-busy={pending}>
      <label htmlFor="provider-choice" className={styles["assignment-label"]}>{currentProviderId ? "Replacement provider" : "Select a provider"}</label>
      <div className={styles["assignment-row"]}>
        <select id="provider-choice" value={providerId} onChange={event => { setProviderId(event.target.value); setMessage(null); }} disabled={pending} required aria-invalid={validationError || undefined} aria-describedby={validationError ? "provider-error" : undefined}><option value="">{`Choose a ${label(serviceType).toLowerCase()} provider`}</option>{choices.map(provider => <option key={provider.id} value={provider.id}>{provider.name} · {label(serviceType)} · {provider.area}, {provider.city} · {label(provider.language)} · {recommendationReason(provider, { city, area, language })}</option>)}</select>
        <button type="submit" disabled={pending} className={`${styles.button} ${styles.primary} ${styles["assignment-submit"]}`}>{pending ? "Saving…" : currentProviderId ? "Save provider" : "Assign provider"}</button>
      </div>
    </form>}
    {feedback}
  </div>;
}
