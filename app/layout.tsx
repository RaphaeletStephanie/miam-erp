import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "M.I.A.M. · ERP", description: "ERP/POS L'Atelier des Saveurs (Marsauceux)" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">
        <div className="filigrane-miam" aria-hidden="true" />
        <div className="filigrane-contenu">{children}</div>
      </body>
    </html>
  );
}
