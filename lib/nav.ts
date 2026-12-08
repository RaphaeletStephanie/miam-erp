export type NavItem = { href: string; label: string };
export type NavModule = { n: number; label: string; icon: string; items: NavItem[] };

/** 7 modules — source unique du menu. */
export const NAV: NavModule[] = [
  { n: 1, label: "Référentiel", icon: "🧠", items: [{ href: "/referentiel", label: "Ingrédients & emballages" }, { href: "/referentiel/recettes", label: "Recettes & produits" }, { href: "/referentiel/offres", label: "Abonnements & grilles" }] },
  { n: 2, label: "Équipements", icon: "⚙️", items: [{ href: "/equipements", label: "Parc, distributeurs, casiers" }] },
  { n: 3, label: "Production", icon: "🍪", items: [{ href: "/production", label: "Plan J-2 → Jour J" }, { href: "/production/planning", label: "Planning croisé" }] },
  { n: 4, label: "Ventes", icon: "🛒", items: [{ href: "/ventes/pos", label: "Caisse (POS)" }, { href: "/ventes/abonnements", label: "Abonnements" }, { href: "/ventes/distributeurs", label: "Distributeurs & casiers" }, { href: "/ventes/revendeurs", label: "Revendeurs B2B" }, { href: "/ventes/ateliers", label: "Ateliers B2C / B2G" }] },
  { n: 5, label: "Stocks & HACCP", icon: "📦", items: [{ href: "/stocks", label: "Stocks multi-points" }, { href: "/stocks/haccp", label: "HACCP" }, { href: "/stocks/cloture", label: "Clôture du soir" }] },
  { n: 6, label: "Pilotage", icon: "📊", items: [{ href: "/pilotage", label: "Tableau de bord flash" }, { href: "/pilotage/achats", label: "Réapprovisionnement" }] },
  { n: 7, label: "Business Plan", icon: "📈", items: [{ href: "/bp", label: "Tableau de bord" }, { href: "/bp/hypotheses", label: "Hypothèses" }, { href: "/bp/resultats", label: "États financiers" }, { href: "/bp/dossier", label: "Dossier bancaire" }] },
];

/** Raccourcis d'accueil par spécialité (l'accès reste total pour les deux profils). */
export const SHORTCUTS: Record<"LABO_PRODUCTION" | "VENTES_PILOTAGE", NavItem[]> = {
  LABO_PRODUCTION: [{ href: "/production", label: "Plan de production" }, { href: "/stocks/haccp", label: "Saisie HACCP" }, { href: "/referentiel/recettes", label: "Recettes" }, { href: "/stocks", label: "Stocks" }, { href: "/pilotage/achats", label: "Achats" }, { href: "/ventes/ateliers", label: "Ateliers" }],
  VENTES_PILOTAGE: [{ href: "/ventes/pos", label: "Caisse" }, { href: "/ventes/abonnements", label: "Abonnements" }, { href: "/ventes/revendeurs", label: "Revendeurs" }, { href: "/pilotage", label: "Tableau de bord" }, { href: "/bp", label: "Business Plan" }, { href: "/stocks/cloture", label: "Clôture" }],
};
