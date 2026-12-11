import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MGRS Global — AI Lead Conversion",
  description: "Every lead called, qualified and followed up automatically.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
