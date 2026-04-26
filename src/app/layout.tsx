import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Derby Receipts",
  description: "Internal receipts workflow for project mapping, upload, processing, and save.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
