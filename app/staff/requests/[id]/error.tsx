"use client";

import Link from "next/link";

export default function RequestError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-5xl rounded-xl border border-rose-200 bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold text-slate-900">Unable to load request</h1><p className="mt-2 text-sm text-slate-600">Please try again.</p><div className="mt-5 flex gap-4"><button onClick={reset} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Try again</button><Link href="/staff" className="self-center text-sm font-semibold text-emerald-700 underline">Back to requests</Link></div></div></main>;
}
