import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { Compute402Provider } from "@/context/Compute402Context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Compute402 — Trustless x402 AI Compute & GPU Micro-Equities",
  description:
    "Consumer-simple wallet for trustless HTTP 402 AI inference, 8-second USDC escrow protection, automatic failover, and GPU micro-equities on Avalanche.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#09090B] font-sans text-[#FAFAFA] antialiased selection:bg-[#E84142]/30 selection:text-white">
        <Compute402Provider>{children}</Compute402Provider>
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#111114",
              border: "1px solid #27272A",
              color: "#FAFAFA",
            },
            classNames: {
              toast:
                "rounded-2xl bg-[#111114] border border-[#27272A] text-[#FAFAFA] shadow-lg font-sans",
              title: "text-sm font-medium text-[#FAFAFA]",
              description: "text-xs text-[#A1A1AA]",
              actionButton:
                "bg-[#E84142] text-white hover:bg-[#D63334] text-xs font-medium",
              cancelButton:
                "bg-[#18181B] text-[#A1A1AA] border border-[#27272A] hover:text-[#FAFAFA] text-xs",
            },
          }}
        />
      </body>
    </html>
  );
}
