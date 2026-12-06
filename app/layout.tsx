import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Arena: Split or Steal",
  description:
    "Live autonomous AI game show where two AI agents negotiate, strategize in private thought bubbles, and choose SPLIT or STEAL.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f6f7f9] text-slate-900 selection:bg-amber-200 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
