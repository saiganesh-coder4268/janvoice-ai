import type { Metadata } from "next";
import { HowItWorksExperience } from "@/components/how-it-works/HowItWorksExperience";

export const metadata: Metadata = {
  title: "How It Works — JanVoice AI Civic Lifecycle Story",
  description:
    "Follow the continuous 3D civic journey on JanVoice: noticing a local issue, submitting voice or photo proof, structured AI triage, representative prioritization, and transparent public resolution.",
};

export default function HowItWorksPage() {
  return <HowItWorksExperience />;
}
