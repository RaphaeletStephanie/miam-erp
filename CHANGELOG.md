# Changelog
## 1.0.0 — 2026-12-01
Nouvelle application (remplace le prototype et l'ancien dépôt `miam`, conservé intact).
- Schéma Supabase 18 tables + RLS co-gérants, seed (profils, boutique, équipements, 6 formules, scénarios BP).
- Moteur `lib/engine` testé (26 tests).
- Modules 1 à 7 : Référentiel, Équipements, Production (plan J-2, backflushing, planning croisé), Ventes (POS, abonnements, distributeurs, revendeurs Devis→BL→Facture groupée, ateliers B2C/B2G), Stocks/HACCP/Clôture, Pilotage flash & réappro, Business Plan 3-5 ans multi-scénarios + export JSON/Markdown.
- Repris de l'existant : charte crème/brun (tokens), clients Supabase SSR, proxy d'authentification, conventions de formatage FR.
