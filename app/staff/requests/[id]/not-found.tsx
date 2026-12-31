import Link from "next/link";

export default function RequestNotFound() {
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold text-slate-900">Request not found</h1><p className="mt-2 text-sm text-slate-600">The request ID is invalid or the request no longer exists.</p><Link href="/staff" className="mt-5 inline-block text-sm font-semibold text-emerald-700 underline">Back to requests</Link></div></main>;
}
