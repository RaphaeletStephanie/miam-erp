export const eur = (v: number | null | undefined, d = 2) =>
  v == null || !isFinite(Number(v)) ? "—" : Number(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }) + " €";
export const nb = (v: number | null | undefined, d = 2) => (v == null || !isFinite(Number(v)) ? "—" : Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d }));
export const pct = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "—" : (v * 100).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %");
export const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("fr-FR") : "—");
export const dateTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const today = () => new Date().toISOString().slice(0, 10);
export const qtyUnit = (q: number, unit: "KG" | "L" | "PIECE") =>
  unit === "PIECE" ? `${nb(q, 0)} pc` : unit === "L" ? (Math.abs(q) >= 1000 ? `${nb(q / 1000, 2)} L` : `${nb(q, 0)} ml`) : Math.abs(q) >= 1000 ? `${nb(q / 1000, 2)} kg` : `${nb(q, 0)} g`;

export const LABELS: Record<string, string> = {
  PATON: "N1 · Pâton", COMPOSANT: "N2 · Préparation", PRODUIT_FINI: "N3 · Produit fini", COFFRET: "Coffret", ABONNEMENT: "Abonnement", KIT_ATELIER: "Kit atelier",
  FOUR: "Four", PETRIN: "Pétrin", FROID: "Froid", POSTE_ATELIER: "Postes atelier", DISTRIBUTEUR: "Distributeur auto", CASIER: "Casier autonome", AUTRE: "Autre",
  AUTOFINANCEMENT: "Autofinancement", EMPRUNT: "Emprunt", LEASING: "Leasing", PROJET: "Projet", ACTIF: "Actif", MAINTENANCE: "Maintenance",
  BOUTIQUE: "Boutique", REVENDEUR: "Revendeur", SUPERMARCHE: "Supermarché", FROMAGERIE: "Fromagerie", CAVE_A_VIN: "Cave à vin", CLUB_SPORT: "Club de sport", CINEMA: "Cinéma", ASSOCIATION: "Association", EPICERIE: "Épicerie",
  VITRINE: "Vitrine", GROSSISTE: "Grossiste", INGREDIENT: "Ingrédient", EMBALLAGE: "Emballage", KG: "kg", L: "L", PIECE: "pièce",
  HEBDO: "Hebdomadaire", MENSUEL: "Mensuel", CLICK_COLLECT: "Click & Collect", CASIER_AUTONOME: "Casier autonome", LIVRAISON: "Livraison",
  PAUSE: "En pause", RESILIE: "Résilié", B2C: "Classique (B2C)", B2G: "Scolaire / collectivité (B2G)", PAR_PERSONNE: "Par personne", FORFAIT: "Forfait groupe",
  PLANIFIEE: "Planifiée", CONFIRMEE: "Confirmée", REALISEE: "Réalisée", ANNULEE: "Annulée",
  A_PAYER: "À payer", ACOMPTE: "Acompte versé", PAYE: "Payé", A_FACTURER: "À facturer", FACTURE: "Facturé",
  RESERVE_SECHE: "Réserve sèche", FROID_CRU: "Froid (frais)", SURGELE: "Surgelé", PREPARATION_ABONNEMENTS: "Préparation abonnements", REASSORT_DISTRIBUTEURS: "Réassort distributeurs", EXPEDITION_B2B: "Expédition B2B", DISTRIBUTEUR_AUTO: "Distributeur auto",
  RECEPTION: "Réception", PRODUCTION_ENTREE: "Production", CONSOMMATION: "Consommation", PERTE_CUISSON: "Perte cuisson", PERTE_FABRICATION: "Perte fabrication", CONGELATION: "Congélation", DECONGELATION: "Décongélation", VENTE: "Vente", TRANSFERT: "Transfert", INVENTAIRE: "Inventaire", INVENDU_RECYCLE: "Invendu recyclé", INVENDU_OFFERT: "Invendu offert / échantillon", INVENDU_JETE: "Invendu jeté",
  TEMPERATURE: "Température", NETTOYAGE: "Nettoyage", CLOTURE_CAISSE: "Clôture de caisse",
  ATELIER_B2C: "Atelier B2C", ATELIER_B2G: "Atelier B2G", TICKET: "Ticket", RELEVE: "Relevé", DEVIS: "Devis", BL: "Bon de livraison",
  BROUILLON: "Brouillon", VALIDE: "Validé", LIVRE: "Livré", ANNULE: "Annulé", ESPECES: "Espèces", CB: "CB", VIREMENT: "Virement", MANDAT_ADMINISTRATIF: "Mandat administratif", PRELEVEMENT: "Prélèvement",
  EMPORTER: "À emporter", SUR_PLACE: "Sur place", LABO_PRODUCTION: "Labo & production", VENTES_PILOTAGE: "Ventes & pilotage",
  PESSIMISTE: "Pessimiste", REALISTE: "Réaliste", OPTIMISTE: "Optimiste", PLAN_A: "Plan A", PLAN_B: "Plan B",
  COMPTOIR: "Boutique / comptoir", APPORT: "Apport", PRET_HONNEUR: "Prêt d'honneur", EMPRUNT_BANCAIRE: "Emprunt bancaire", SUBVENTION: "Subvention",
  LOYER: "Loyer", ENERGIE: "Énergie", ASSURANCE: "Assurance", HONORAIRES: "Honoraires", MARKETING: "Marketing", TELECOM: "Télécom", ENTRETIEN: "Entretien", REMUNERATION_GERANT: "Rémunération dirigeante", SALAIRE: "Salaires",
  REVENDEUR_VITRINE: "Revendeur (vitrine)", REVENDEUR_GROSSISTE: "Revendeur (grossiste)",
};
export const label = (k: string | null | undefined) => (k ? (LABELS[k] ?? k) : "—");
/** Décalage de jours depuis maintenant (fonction utilitaire hors rendu). */
export const shiftDays = (n: number) => new Date(Date.now() + n * 86400000);
