import { auth } from "@clerk/nextjs/server";
import ProtectedLayoutClient from "./layout.client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await auth.protect();

  return (
    <ProtectedLayoutClient>
      {children}
    </ProtectedLayoutClient>
  );
}
