# Instructions Claude — miam-erp
- Décideur : Raphaël (non développeur). Réponses en français, concises.
- Calculs = fonctions pures dans `lib/engine/` + tests (`tests/unit`). Jamais de calcul métier dupliqué dans les pages.
- Schéma : uniquement via nouvelle migration `supabase/migrations/NNN_*.sql`, puis régénérer `types/database.ts`.
- Pas de rôles ni de workflows : les 2 co-gérants ont tous les droits ; le profil actif sert à l'UX et à `created_by`.
- Données fictives autorisées en base (décision du 01/12/2026), toujours marquées `is_fictitious = true` (ingrédients, recettes) et exclues de tous les calculs : `loadCatalog` les retire par défaut ; `withFictitious: true` réservé à l'affichage du référentiel. Aucun secret dans le dépôt.
- Avant commit : `npm test && npm run lint && npx tsc --noEmit && npm run build`.
