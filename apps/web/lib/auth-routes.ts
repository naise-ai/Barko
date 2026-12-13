import { NextRequest, NextResponse } from "next/server";
import { getApiOrigin } from "./server-api";

type AuthResponse = {
  data?: {
    token: string;
    user: { role: "customer" | "admin" };
  };
  error?: { message?: string };
};

function safeDestination(value: FormDataEntryValue | null, role: "customer" | "admin") {
  const destination = typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : role === "admin" ? "/admin" : "/";
  if (role === "admin") return destination.startsWith("/admin") ? destination : "/admin";
  return destination.startsWith("/admin") ? "/" : destination;
}

export async function handleAuthForm(request: NextRequest, action: "login" | "register") {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-site sign-in requests are not allowed." }, { status: 403 });
  }
  const form = await request.formData();
  const formPage = action === "register" ? "/signup" : "/signin";
  const credentials: Record<string, string> = {};
  for (const field of ["name", "email", "password"]) {
    const value = form.get(field);
    if (typeof value === "string") credentials[field] = value;
  }

  try {
    const response = await fetch(`${getApiOrigin()}/api/v1/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
      cache: "no-store"
    });
    const result = await response.json() as AuthResponse;
    if (!response.ok || !result.data?.token) {
      const error = result.error?.message || "Sign-in failed. Please try again.";
      const destination = new URL(formPage, request.url);
      destination.searchParams.set("next", String(form.get("next") || "/"));
      destination.searchParams.set("error", error);
      return NextResponse.redirect(destination, 303);
    }

    const destination = safeDestination(form.get("next"), result.data.user.role);
    const redirect = NextResponse.redirect(new URL(destination, request.url), 303);
    redirect.cookies.set("barko-auth", result.data.token, {
      httpOnly: true,
      maxAge: 60 * 60 * 12,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
    });
    return redirect;
  } catch {
    const destination = new URL(formPage, request.url);
    destination.searchParams.set("next", String(form.get("next") || "/"));
    destination.searchParams.set("error", "The sign-in service is temporarily unavailable.");
    return NextResponse.redirect(destination, 303);
  }
}
