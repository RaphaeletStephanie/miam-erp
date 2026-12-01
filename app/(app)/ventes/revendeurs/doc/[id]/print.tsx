"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="rounded-md bg-brun px-4 py-2 text-sm text-white">Imprimer / PDF</button>;
}
