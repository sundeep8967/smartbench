import "./styles/styles.css";
import "./styles/nav-active.css";

export const metadata = {
  title: "SmartBench - Construction Workforce Marketplace",
  description: "Sourcing, deployment, and payroll all in one platform connected to a marketplace of verified tradespeople.",
};

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="marketing-layout">
      {children}
    </div>
  );
}
