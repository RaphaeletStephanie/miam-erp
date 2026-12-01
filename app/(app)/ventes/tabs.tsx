import { Tabs } from "@/components/ui/kit";
export const SalesTabs = ({ current }: { current: string }) => (
  <Tabs current={current} items={[{ href: "/ventes/pos", label: "Caisse" }, { href: "/ventes/abonnements", label: "Abonnements" }, { href: "/ventes/distributeurs", label: "Distributeurs & casiers" }, { href: "/ventes/revendeurs", label: "Revendeurs B2B" }, { href: "/ventes/ateliers", label: "Ateliers" }]} />
);
