import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TernakSiaga — Kesiapsiagaan Logistik Evakuasi Ternak Lereng Gunung Api",
  description:
    "Sistem dukungan keputusan (DSS) alokasi agregat logistik evakuasi ternak berbasis bukti resmi MAGMA Indonesia (PVMBG) dan optimasi OR-Tools CP-SAT.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="bg-[#FFFFFF] text-[#000000] antialiased">{children}</body>
    </html>
  );
}
