import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai, Outfit } from "next/font/google";
import localFont from "next/font/local";
import {
  getSiteUrl,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
} from "./lib/site-metadata";
import "./globals.css";
import "./phoenician.css";
import "./members.css";
import "./noom-features.css";
import "./landing-3d.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-thai",
  subsets: ["thai"],
  weight: ["400", "500", "600", "700"],
});

// Noto Sans Phoenician (OFL, see app/fonts/OFL.txt). Renders the Phoenician
// Unicode block, and also maps Latin A-Z to Phoenician letters.
const phoenicianGlyph = localFont({
  src: "./fonts/YWCPhoenician-Regular.woff2",
  variable: "--font-pho-glyph",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: "House of Phoenician · YWC21" }],
  creator: "House of Phoenician · YWC21",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "th_TH",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#f2e8d5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${outfit.variable} ${notoSansThai.variable} ${phoenicianGlyph.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
