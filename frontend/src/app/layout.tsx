import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aethera® — Beyond silence, we build the eternal.",
  description:
    "Building platforms for brilliant minds, fearless makers, and thoughtful souls. Through the noise, we craft digital havens for deep work and pure flows.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="bg-[#FFFFFF] text-[#000000] antialiased">{children}</body>
    </html>
  );
}
