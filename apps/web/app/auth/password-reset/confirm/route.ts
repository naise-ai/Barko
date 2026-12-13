import { NextRequest } from "next/server";
import { forwardPasswordReset } from "../../../../lib/password-reset-routes";

export async function POST(request: NextRequest) {
  return forwardPasswordReset(request, "confirm");
}
