import { Tabs } from "@/components/ui/kit";
export const RefTabs = ({ current }: { current: string }) => (
  <Tabs current={current} items={[{ href: "/referentiel", label: "Ingrédients & emballages" }, { href: "/referentiel/recettes", label: "Recettes & produits" }, { href: "/referentiel/offres", label: "Abonnements & grilles" }]} />
);
