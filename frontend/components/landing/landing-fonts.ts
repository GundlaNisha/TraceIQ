import { Bricolage_Grotesque, JetBrains_Mono, Manrope } from "next/font/google";

export const landingDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--landing-display",
  display: "swap",
  axes: ["opsz"],
});

export const landingBody = Manrope({
  subsets: ["latin"],
  variable: "--landing-body",
  display: "swap",
});

export const landingMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--landing-mono",
  display: "swap",
});

export const landingFontClassName = `${landingDisplay.variable} ${landingBody.variable} ${landingMono.variable}`;
