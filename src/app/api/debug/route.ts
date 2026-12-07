import { NextResponse } from "next/server";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase/config";

export async function GET() {
  try {
    const snapshot = await getDocs(collection(db, "complaints"));
    return NextResponse.json({
      status: "ok",
      complaintsCount: snapshot.size,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database check failed";
    return NextResponse.json({ status: "degraded", error: message }, { status: 500 });
  }
}
