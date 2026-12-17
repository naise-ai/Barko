import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifyAuthToken } from "../../../lib/auth-token";

export async function GET() {
  const token = (await cookies()).get("barko-auth")?.value;
  const claims = verifyAuthToken(token);
  return NextResponse.json(
    { authenticated: claims?.role === "customer" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
