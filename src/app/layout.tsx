
import type { Metadata, Viewport } from "next";
import { Inter, Fraunces } from "next/font/google";
import "./globals.css";
import { FirebaseClientProvider } from "@/firebase/client-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { MetaConsent } from '@/components/meta-consent';
import { AttributionCapture } from '@/components/attribution-capture';
import { PageTracker } from '@/components/page-tracker';
import { TrialGate } from '@/components/trial-gate';
import { PilotBar } from '@/components/pilot-bar';
import { BottomNav } from '@/components/bottom-nav';
import { LastSessionWriter } from '@/components/last-session-writer';
import { SITE_URL } from '@/lib/site';

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Títulos: Fraunces (serifada). Corpo do texto: Inter.
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

export const metadata: Metadata = {
  title: "Proova AI — Automação de Avaliações no Google Meu Negócio com IA",
  description: "Colete avaliações reais, resolva críticas direto com o cliente e responda avaliações do Google com ajuda de Inteligência Artificial.",
  metadataBase: new URL(SITE_URL),
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico?v=proova", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/favicon-16x16.png?v=proova", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=proova", sizes: "32x32", type: "image/png" },
      { url: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png?v=proova",
    other: [
      {
        rel: "maskable-icon",
        url: "/maskable_icon_x48.png",
        sizes: "48x48",
        type: "image/png",
      },
      {
        rel: "maskable-icon",
        url: "/maskable_icon_x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        rel: "maskable-icon",
        url: "/maskable_icon_x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  },
  openGraph: {
    title: "Proova AI — Automação de Avaliações no Google Meu Negócio com IA",
    description: "Colete avaliações reais, resolva críticas direto com o cliente e responda avaliações do Google com ajuda de Inteligência Artificial.",
    url: SITE_URL,
    siteName: 'Proova AI',
    images: [
      {
        url: 'https://picsum.photos/seed/proova-og/1200/630',
        width: 1200,
        height: 630,
        alt: 'Proova AI — Gestão de Reputação com IA',
      },
    ],
    locale: 'pt_BR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: "Proova AI — Automação de Avaliações no Google Meu Negócio com IA",
    description: "Colete avaliações reais, resolva críticas direto com o cliente e responda avaliações do Google com ajuda de Inteligência Artificial.",
    images: ['https://picsum.photos/seed/proova-og/1200/630'],
  },
  // Verificação do site (perfil de empresa do ChatGPT): vira <meta name="business-profile-verification"> no <head> da página inicial.
  other: {
    'business-profile-verification': 'tItKQLmGX89aBn0zmhwkWQksNFV3T-xx_yFkVdpBUxU',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`h-full ${inter.variable} ${fraunces.variable}`}>
      <body className={`${inter.className} antialiased h-full bg-background`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          enableColorScheme={true}
          disableTransitionOnChange
        >
          <FirebaseClientProvider>
            <TrialGate>
              {children}
              <BottomNav />
            </TrialGate>
            <MetaConsent googleLive={process.env.VERCEL_ENV === 'production' && process.env.GOOGLE_ADS_MODE === 'live'} />
            <AttributionCapture />
            <PageTracker />
            <PilotBar />
            <LastSessionWriter />
            <Toaster />
          </FirebaseClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
