import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_MAX_AGE,
  ACCESS_TOKEN_SEED,
  PIN_HASH,
} from "@/lib/access";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function hashesMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function POST(request: NextRequest) {
  let pin = "";
  try {
    const body: unknown = await request.json();
    if (
      body !== null &&
      typeof body === "object" &&
      "pin" in body &&
      typeof (body as { pin: unknown }).pin === "string"
    ) {
      pin = (body as { pin: string }).pin;
    }
  } catch {
    /* malformed body — treated as a failed attempt */
  }

  if (!pin || !hashesMatch(sha256Hex(pin), PIN_HASH)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, sha256Hex(ACCESS_TOKEN_SEED), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
