"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="inline-flex items-center rounded-lg bg-brun px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-cacao">Imprimer / enregistrer en PDF</button>;
}
