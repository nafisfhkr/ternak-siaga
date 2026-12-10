import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TernakSiaga — Foundation",
  description: "DSS logistik evakuasi ternak sapi — mode simulasi Phase 0",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
