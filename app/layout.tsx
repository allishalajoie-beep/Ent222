import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Student Support App",
  description: "A wellness dashboard and student support web app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}