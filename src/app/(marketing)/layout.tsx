import { Metadata } from "next";
import "./styles/styles.css";
import "./styles/pages.css";
import "./styles/nav-active.css";

export const metadata: Metadata = {
  title: {
    template: "%s | SmartBench",
    default: "SmartBench | Construction Labor Marketplace",
  },
  description: "Sourcing, deployment, and payroll all in one platform connected to a marketplace of verified tradespeople.",
  metadataBase: new URL("https://www.smartbench.app"),
};

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="marketing-layout">
      {/* Google Fonts — Marketing site only */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Oswald:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
      {/* Material Icons — Marketing site only */}
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        rel="stylesheet"
      />
      {children}
    </div>
  );
}
