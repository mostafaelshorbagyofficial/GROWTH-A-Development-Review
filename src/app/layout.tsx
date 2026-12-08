import type { Metadata } from "next";
import { Toaster } from "sonner";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/500.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://growth-a-management1.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "GROWTH A — نظام إدارة الأعمال",
    template: "%s | GROWTH A",
  },
  description:
    "المنصة الداخلية الرسمية لإدارة الأعمال والمشاريع والمهام والحضور وفريق العمل لوكالة GROWTH A لتطوير الأعمال والتسويق.",
  openGraph: {
    type: "website",
    locale: "ar_EG",
    url: siteUrl,
    siteName: "GROWTH A",
    title: "GROWTH A — نظام إدارة الأعمال",
    description:
      "المنصة الداخلية الرسمية لإدارة الأعمال والمشاريع والمهام والحضور وفريق العمل لوكالة GROWTH A لتطوير الأعمال والتسويق.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GROWTH A — نظام إدارة الأعمال",
    description:
      "المنصة الداخلية الرسمية لإدارة الأعمال والمشاريع والمهام والحضور وفريق العمل لوكالة GROWTH A لتطوير الأعمال والتسويق.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="font-sans antialiased min-h-screen bg-[#F8F6F0] text-[#151515]">
        {children}
        <Toaster
          position="top-left"
          dir="rtl"
          toastOptions={{
            style: {
              fontFamily: "'Cairo', system-ui, sans-serif",
              background: "#FFFFFF",
              color: "#151515",
              border: "1px solid #E2DDD0",
            },
          }}
        />
      </body>
    </html>
  );
}
