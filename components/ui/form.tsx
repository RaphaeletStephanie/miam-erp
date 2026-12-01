"use client";
import type { ReactNode } from "react";

/** Champ libellé + message d'erreur accessible. */
export function Field({ label, name, error, children, hint }: { label: string; name: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm" htmlFor={name}>
      <span className="font-medium">{label}</span>
      {hint && <span className="block text-xs text-brun-clair">{hint}</span>}
      <div className="mt-1">{children}</div>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </label>
  );
}
export const inputCls = "w-full rounded border border-bord bg-white px-2 py-1.5";
export function Status({ state }: { state: { ok?: string; error?: string } }) {
  if (state.error) return <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">{state.error}</p>;
  if (state.ok) return <p role="status" className="rounded bg-green-50 p-2 text-sm text-green-800">{state.ok}</p>;
  return null;
}
export function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return <button disabled={pending} className="rounded bg-brun px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60">{pending ? "Enregistrement…" : children}</button>;
}
