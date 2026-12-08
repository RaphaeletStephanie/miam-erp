# Instructions Claude — miam-erp
- Décideur : Raphaël (non développeur). Réponses en français, concises.
- Calculs = fonctions pures dans `lib/engine/` + tests (`tests/unit`). Jamais de calcul métier dupliqué dans les pages.
- Schéma : uniquement via nouvelle migration `supabase/migrations/NNN_*.sql`, puis régénérer `types/database.ts`.
- Gouvernance (08/12/2026) : SARL à l'IS, Raphaël 50 % / Stéphanie 50 %, **Stéphanie seule gérante**, Raphaël associé non-gérant ; rémunérations à 0 € au lancement, bénéfices conservés.
- Pas de rôles ni de workflows dans l'application : les 2 associés ont tous les droits ; le profil actif sert à l'UX et à `created_by`. (La RLS `is_co_gerant` garde son nom technique.)
- Données fictives autorisées en base (décision du 01/12/2026), toujours marquées `is_fictitious = true` (ingrédients, recettes) et exclues de tous les calculs : `loadCatalog` les retire par défaut ; `withFictitious: true` réservé à l'affichage du référentiel. Aucun secret dans le dépôt.
- Avant commit : `npm test && npm run lint && npx tsc --noEmit && npm run build`.
