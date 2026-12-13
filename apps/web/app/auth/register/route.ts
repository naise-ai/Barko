import { NextRequest } from "next/server";
import { handleAuthForm } from "../../../lib/auth-routes";

export async function POST(request: NextRequest) {
  return handleAuthForm(request, "register");
}
