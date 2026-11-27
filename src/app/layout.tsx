import type { Metadata } from "next";
import type { ReactElement, ReactNode } from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MATCH — Campus opportunities", template: "%s | MATCH" },
  description: "Discover scholarships and competitions, check your eligibility, and stay on top of deadlines. Built for ITB undergraduates.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
