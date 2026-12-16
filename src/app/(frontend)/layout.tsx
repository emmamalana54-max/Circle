import React from "react"
import type { Metadata, Viewport } from "next"
import Script from "next/script"
import { DM_Sans, Manrope } from "next/font/google"
import { BodyCustomCode, renderHeadCustomCode } from "@/lib/make-custom-code"
import {
  makeSiteSettings,
  sanitizeHtmlAttribute,
} from "@/lib/make-site-settings"
import { themeInitScript } from "@/lib/theme"
import { ServiceWorkerRegister } from "./_notifications/service-worker-register"
import "./styles.css"

const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", variable: "--font-dm-sans" })
const manrope = Manrope({ subsets: ["latin"], display: "swap", variable: "--font-manrope" })

const defaultTitle = "Circle — Our happy place"
const title = makeSiteSettings.title ?? defaultTitle
const description =
  makeSiteSettings.description ??
  "A private corner for your favorite people."
const favicon = makeSiteSettings.icons?.icon
const socialImage = makeSiteSettings.openGraph?.image
const googleAnalyticsId = sanitizeHtmlAttribute(
  makeSiteSettings.analytics?.googleAnalyticsId,
)

// Browser chrome colour (address bar / status bar) on phones, matching the light and dark page backgrounds.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#181615" },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title,
  description,
  // Web App Manifest: lets phones install Circle to the Home Screen. On iPhone/iPad this is REQUIRED for notifications (iOS 16.4+).
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Circle", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Older iOS (16.4-17) only recognises Apple's own tag for "open as an app from the Home Screen".
  other: { "apple-mobile-web-app-capable": "yes" },
  robots:
    makeSiteSettings.robots?.index === false
      ? { follow: false, index: false }
      : undefined,
  icons: favicon
    ? { icon: favicon }
    : {
        icon: [
          { url: "/favicon.ico", sizes: "any" },
          { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
          { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
          { url: "/favicon.png", sizes: "512x512", type: "image/png" },
        ],
        apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      },
  openGraph: {
    title,
    description,
    images: socialImage ? [socialImage] : undefined,
  },
  twitter: socialImage
    ? {
        card: "summary_large_image",
        images: [socialImage],
      }
    : undefined,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const language = sanitizeHtmlAttribute(makeSiteSettings.language) || "en"
  const addBypassLinks = makeSiteSettings.accessibility?.addBypassLinks === true
  const customScripts = makeSiteSettings.customScripts

  return (
    <html lang={language} suppressHydrationWarning className={`${dmSans.variable} ${manrope.variable}`}>
      <head>
        {/* Applies the saved light/dark choice before the first paint so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {renderHeadCustomCode(customScripts?.headStart, "head-start")}
        {renderHeadCustomCode(customScripts?.headEnd, "head-end")}
      </head>
      {/* Writing extensions attach their own data-* attributes to body before
          hydration. Tolerate those attributes here, not across the app tree. */}
      <body suppressHydrationWarning className="min-h-screen bg-white text-zinc-950 antialiased dark:bg-[#181615] dark:text-[#F5F2EE]">
        <BodyCustomCode html={customScripts?.bodyStart} />
        {addBypassLinks && (
          <a className="figma-bypass-link" href="#root">
            Skip to content
          </a>
        )}
        <div id="root" tabIndex={-1}>
          {children}
        </div>
        {googleAnalyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="figma-google-analytics" strategy="afterInteractive">
              {`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(googleAnalyticsId)});
`}
            </Script>
          </>
        )}
        <BodyCustomCode html={customScripts?.bodyEnd} />
        {/* Registers the service worker that shows push notifications (see public/sw.js). */}
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
