import { NextResponse } from "next/server";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { requireAuthenticatedCaller } from "@/lib/auth/serverAuth";
import { computeLivePlatformStats } from "@/lib/complaints/stats";
import { Complaint } from "@/types";

export async function GET(req: Request) {
  const { caller, errorResponse } = await requireAuthenticatedCaller(req, {
    allowedRoles: ["mp", "authority", "admin"],
    allowDemoMode: true,
  });
  if (errorResponse || !caller) {
    return errorResponse!;
  }

  try {
    const snapshot = await getDocs(collection(db, "complaints"));
    const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Complaint));
    const { stats } = computeLivePlatformStats(rows, { allowDemoIds: false });
    return NextResponse.json({
      status: "ok",
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { status: "degraded", error: "Database connectivity check failed." },
      { status: 500 }
    );
  }
}
