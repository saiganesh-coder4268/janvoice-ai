import type { Metadata } from "next";
import { HowItWorksRouter } from "@/components/how-it-works/HowItWorksRouter";

export const metadata: Metadata = {
  title: "How It Works — JanVoice Civic Intelligence",
  description:
    "Follow how an everyday neighborhood voice report in JanVoice moves cleanly from a street corner to civic action and verified resolution.",
};

export default function HowItWorksPage() {
  return <HowItWorksRouter />;
}
