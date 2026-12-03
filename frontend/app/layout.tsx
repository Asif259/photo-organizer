/* Designed & built by Moh Asraful Hasan Asif */
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Photo Organizer",
  description: "Organize photos by capture date, right in your browser.",
  authors: [{ name: "Moh Asraful Hasan Asif" }],
  other: { author: "Moh Asraful Hasan Asif" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en" data-type="software"
      className="h-full antialiased"
    >
      <head><link rel="stylesheet" href="/studio/workspace.css" /></head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
