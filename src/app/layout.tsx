import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Life Hub — ศูนย์ควบคุมบ้านอัจฉริยะ",
  description: "Smart Home Dashboard เชื่อมต่อ Tuya / Smart Life Cloud API",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="antialiased">{children}</body>
    </html>
  );
}
