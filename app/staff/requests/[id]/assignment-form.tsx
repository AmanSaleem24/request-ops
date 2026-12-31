"use client";

import { useState, type FormEvent } from "react";
import { alternativeProviders } from "@/lib/eligible-providers";
import type { ProviderOption } from "@/lib/eligible-providers";

type Props = {
  requestId: string;
  currentProviderId: string | null;
  serviceType: string;
  closed: boolean;
  providers: ProviderOption[];
  onRefresh: () => Promise<void>;
};

function label(value: string): string {
  if (value === "AC_REPAIR") return "AC Repair";
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AssignmentForm({ requestId, currentProviderId, serviceType, closed, providers, onRefresh }: Props) {
  const [providerId, setProviderId] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const choices = alternativeProviders(providers, currentProviderId);
  const selected = choices.find((provider) => provider.id === providerId);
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
      setMessage({ kind: "success", text: currentProviderId ? "Provider changed." : "Provider assigned." });
      try { await onRefresh(); }
      catch { setMessage({ kind: "error", text: "Provider saved, but details could not reload. Refresh the page." }); }
    } catch {
      setMessage({ kind: "error", text: "Unable to assign provider. Please try again." });
    } finally {
      setPending(false);
    }
  }

  if (closed || choices.length === 0) return <>
    <p className="mt-4 text-sm text-slate-600">{closed
      ? "Assignments are unavailable for closed requests."
      : currentProviderId
        ? "No other active providers offer this service. The current provider remains assigned."
        : "No active providers offer this service yet."}</p>
    {message && <p role={message.kind === "error" ? "alert" : "status"} className={`mt-3 text-sm ${message.kind === "error" ? "text-rose-700" : "text-emerald-700"}`}>{message.text}</p>}
  </>;

  return (
    <form onSubmit={submit} noValidate className="mt-4 border-t border-slate-200 pt-4">
      <label htmlFor="provider-choice" className="block text-sm font-medium text-slate-900">
        {currentProviderId ? "Available replacements" : "Available providers"}
      </label>
      <p id="provider-hint" className="mt-1 text-xs text-slate-600">Active {label(serviceType)} providers · closest locations first</p>
      <select
        id="provider-choice"
        value={providerId}
        onChange={(event) => { setProviderId(event.target.value); setMessage(null); }}
        disabled={pending}
        required
        aria-invalid={validationError || undefined}
        aria-describedby={validationError ? "provider-hint provider-error" : "provider-hint"}
        className="mt-2 block w-full max-w-xl rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:opacity-60"
      >
        <option value="">Select a provider</option>
        {choices.map((provider) => (
          <option key={provider.id} value={provider.id}>
            {provider.name} · {provider.area}, {provider.city} · {label(provider.language)}
          </option>
        ))}
      </select>
      {selected && <p className="mt-2 text-xs text-slate-600">{label(serviceType)} · {selected.area}, {selected.city} · {label(selected.language)}</p>}
      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Saving…" : currentProviderId ? "Change Provider" : "Assign Provider"}
      </button>
      {message && <p id={validationError ? "provider-error" : undefined} role={message.kind === "error" ? "alert" : "status"} className={`mt-3 text-sm ${message.kind === "error" ? "text-rose-700" : "text-emerald-700"}`}>{message.text}</p>}
    </form>
  );
}
