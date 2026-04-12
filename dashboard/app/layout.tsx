import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Monty Hall Benchmark Dashboard",
  description: "Benchmark dashboard for the distributed Monty Hall simulation"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
