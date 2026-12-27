import type { Metadata, Viewport } from "next";
import { Mountains_of_Christmas, Outfit } from "next/font/google";
import "./globals.css";

const display = Mountains_of_Christmas({
  variable: "--font-xmas",
  weight: ["400", "700"],
  subsets: ["latin"],
});

const body = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Amigo Secreto Navideño Panchitos 🎄",
  description: "Regístrate, pide tu regalo y descubre a quién le darás en el sorteo navideño.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1026",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
