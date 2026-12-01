import { Tabs } from "@/components/ui/kit";
export const StockTabs = ({ current }: { current: string }) => (
  <Tabs current={current} items={[{ href: "/stocks", label: "Stocks & traçabilité" }, { href: "/stocks/haccp", label: "HACCP" }, { href: "/stocks/cloture", label: "Clôture du soir" }]} />
);
