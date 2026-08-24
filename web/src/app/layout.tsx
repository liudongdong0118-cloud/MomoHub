import type { Metadata } from "next";
import Script from "next/script";
import { Noto_Sans_SC } from "next/font/google";
import { appUrl } from "@/lib/config";
import { SITE_TAGLINE } from "@/lib/site";
import "./globals.css";

const sans = Noto_Sans_SC({
  weight: ["400", "500", "700"],
  display: "swap",
  preload: false,
  variable: "--font-sc",
  adjustFontFallback: true,
});

function siteOrigin() {
  try {
    return new URL(appUrl() || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  title: {
    default: "喵喵社区",
    template: "%s · 喵喵社区",
  },
  description: SITE_TAGLINE,
};

const themeScript = `try{var t=localStorage.getItem('miao-theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={`${sans.className} ${sans.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full bg-paper font-sans text-ink antialiased">
        <Script id="miao-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
