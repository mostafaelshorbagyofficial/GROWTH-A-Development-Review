import type { Metadata } from "next";
import { Toaster } from "sonner";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/500.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "GROWTH A — نظام إدارة الأعمال",
  description:
    "منصة إدارة الأعمال والمشاريع والفريق الداخلية لوكالة GROWTH A لتطوير الأعمال والتسويق",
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
