import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import { StartupReveal } from "@/components/StartupReveal";
import "./globals.css";

export const metadata: Metadata = {
  title: "Start and Do",
  description: "One concrete action to get back to the work you care about.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <StartupReveal />
      </body>
    </html>
  );
}
