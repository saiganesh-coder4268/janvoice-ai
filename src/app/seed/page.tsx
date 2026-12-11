"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { seedDatabase } from "@/lib/firebase/seed";
import { isDemoMode } from "@/lib/demo/demoData";

const SEED_ALLOWED = process.env.NODE_ENV !== "production" || isDemoMode();

export default function SeedPage() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!SEED_ALLOWED) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-muted p-4">
        <div className="bg-card p-8 rounded-xl shadow-sm border border-border text-center max-w-md space-y-4">
          <h1 className="text-2xl font-bold">Database Seeder Disabled</h1>
          <p className="text-sm text-muted-foreground">
            Seeding dummy fixture data is disabled in production builds without demo mode enabled.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const handleSeed = async () => {
    setLoading(true);
    try {
      await seedDatabase();
      setSuccess(true);
    } catch (error) {
      console.error(error);
      alert("Seeding failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-muted">
      <div className="bg-card p-8 rounded-xl shadow-sm border border-border text-center max-w-md">
        <h1 className="text-2xl font-bold mb-4">Database Seeder</h1>
        <p className="text-muted-foreground mb-8">This will populate Firestore with dummy demo data for JanVoice AI .</p>

        <Button
          onClick={handleSeed}
          disabled={loading || success}
          className="w-full"
        >
          {loading ? "Seeding..." : success ? "Seeding Complete!" : "Seed Database"}
        </Button>
      </div>
    </div>
  );
}
