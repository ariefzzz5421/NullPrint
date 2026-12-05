import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, ACCESS_TOKEN_SEED } from "@/lib/access";

async function deriveAccessToken(): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ACCESS_TOKEN_SEED),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function middleware(request: NextRequest) {
  const accessToken = await deriveAccessToken();

  if (request.cookies.get(ACCESS_COOKIE)?.value === accessToken) {
    return NextResponse.next();
  }

  const gateUrl = request.nextUrl.clone();
  gateUrl.pathname = "/gate";
  gateUrl.search = "";
  gateUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(gateUrl, 307);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.svg|gate|api/unlock).*)",
  ],
};
