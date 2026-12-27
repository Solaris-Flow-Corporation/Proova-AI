import { NextResponse } from "next/server";
import {
  reserveLink,
  shortDestination,
  verifiedName,
} from "@/app/gerador-qr-code-google/short-link";
import { adminDb } from "@/lib/firebase-admin";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });

  const body = await request.json().catch(() => null);
  const url = shortDestination(body?.url);
  if (!url) return new Response(null, { status: 400 });

  try {
    await checkRateLimit("qr_link", 15);
  } catch {
    return new Response(null, { status: 429 });
  }

  try {
    const name = verifiedName(url, body.name, body.signature);
    const code = await reserveLink(adminDb(), url, name);
    return NextResponse.json({ path: "/r/" + code });
  } catch {
    return new Response(null, { status: 503 });
  }
}
