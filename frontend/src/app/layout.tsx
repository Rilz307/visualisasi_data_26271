import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: {
    default: "KKP Insight · Produksi Perikanan & Intelijen Komoditas",
    template: "%s · KKP Insight",
  },
  description:
    "Dashboard eksekutif produksi perikanan dan intelijen komoditas Kementerian Kelautan dan Perikanan, dibangun dari data statistik KKP yang dibersihkan secara otomatis.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
