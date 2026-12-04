import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ieOriginalityScan – similarity checker",
  description: "Open-source similarity checker and writing assistant. Find matching wording, fix it honestly, cite properly. Runs in your browser.",
  icons: { icon: "/ieOriginalityScan.png", apple: "/ieOriginalityScan.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Apply the saved theme before first paint.
const THEME = `try{var t=JSON.parse(localStorage.getItem("oc-prefs")||"{}").theme;if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Source+Serif+4:ital,wght@0,400..700;1,400..700&display=swap" />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body className="font-sans text-[15px] leading-normal antialiased">{children}</body>
    </html>
  );
}
