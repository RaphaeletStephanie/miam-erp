# M.I.A.M. — ERP/POS omnicanal (L'Atelier des Saveurs)

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind 4 · Supabase (PostgreSQL, Auth, RLS).

## Lancer en local
```bash
npm install
cp .env.example .env.local   # renseigner NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:3000
npm test && npm run lint && npx tsc --noEmit && npm run build
```

## Base Supabase
Projet « Raphaël & Stéphanie Project » (`prgcwjxptyskcmhmujxz`). Migrations versionnées dans `supabase/migrations/` (001 à 004, appliquées) ; amorçage `supabase/seed.sql` (appliqué : 2 profils, boutique, 4 équipements à compléter, 6 formules d'abonnements, 3 scénarios BP).

**Accès** : RLS « associés » (fonction `is_co_gerant`) — seul un utilisateur Supabase Auth dont l'e-mail correspond à un `profiles.email` voit les données. Créer les 2 comptes : Supabase › Authentication › Users › *Add user* (e-mails des profils), puis désactiver les inscriptions publiques (Authentication › Sign In / Providers › *Allow new users to sign up* : off).

## Déploiement Vercel
Importer le dépôt `RaphaeletStephanie/miam-erp`, variables `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Architecture
| Dossier | Rôle |
|---|---|
| `lib/engine/` | Moteur pur et testé : BOM récursif, COGS, feu tricolore, inflation, allergènes INCO, TVA, capacité, production/backflushing, KPI, Business Plan |
| `lib/data/` | Chargement Supabase + calculs (source unique de vérité) |
| `app/(app)/…` | 7 modules : `referentiel`, `equipements`, `production`, `ventes/*`, `stocks/*`, `pilotage/*`, `bp/*` |
| `supabase/migrations/` | Schéma 18 tables, triggers (numérotation, totaux TVA, blocage allergènes/jauge, verrou créneaux, historique prix) |

Règles clés : masses en g, coûts matière `numeric(10,4)`, prix `numeric(10,2)` ; feu VERT ≤ 28 % < ORANGE ≤ 30 % < ROUGE ; alerte inflation > +5 % ; TVA 5,5 / 10 / 20 % ; en caisse le TTC fait foi.

## Hypothèses à valider (non décidées)
- Prix d'une formule d'abonnement = prix **par remise (box)** ; MRR = prix HT × remises/mois (hebdo 4,33).
- Composition des 6 formules, capacités et Capex des équipements, toutes les hypothèses BP : à saisir (aucune donnée fictive en base).
- IS au taux PME 15 % / 25 % ; prêt d'honneur traité comme ressource remboursée par la société ; amortissement par défaut 60 mois ; saisonnalité par défaut : août fermé.
- Factures : mentions légales (SIRET, TVA intracom, pénalités) à compléter ; pas une plateforme de facturation électronique agréée.
