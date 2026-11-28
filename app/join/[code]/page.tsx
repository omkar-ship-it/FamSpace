import type { Metadata } from "next";
import App from "@/components/App";

export const metadata: Metadata = { title: "You're invited to FamCircle", description: "Join your family's circle: see everyone got home, and share the little moments of the day." };

export default async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <App joinCode={code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)} />;
}
