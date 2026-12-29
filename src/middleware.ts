import { NextRequest, NextResponse } from "next/server";

const STATIC_ALLOWED_ORIGINS = new Set([
  "https://thuchi-eight.vercel.app",
  "https://www.ganjingworld.com",
  "https://ganjingworld.com",
  "http://localhost:3000",
]);

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (STATIC_ALLOWED_ORIGINS.has(origin)) return true;
  if (process.env.NODE_ENV !== "production" && origin.startsWith("http://localhost:")) return true;

  const extra = process.env.GANJING_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  if (extra.includes(origin)) return true;

  try {
    const url = new URL(origin);
    if (url.protocol === "https:" && (url.hostname.endsWith(".ganjingworld.com") || url.hostname.endsWith(".gjw.io"))) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  const allowed = isAllowedOrigin(origin);

  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 204 });
    if (allowed && origin) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.headers.set("Access-Control-Max-Age", "86400");
      res.headers.set("Vary", "Origin");
    }
    return res;
  }

  const res = NextResponse.next();
  if (allowed && origin) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.headers.set("Vary", "Origin");
  }
  return res;
}

export const config = {
  matcher: "/api/:path*",
};
