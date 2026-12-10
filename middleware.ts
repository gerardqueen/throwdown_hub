import { NextResponse, type NextRequest } from "next/server";

// Cheap gate: bounce signed-out visitors to /login for private areas.
// Full permission checks happen in each page/action (lib/auth.ts).
export function middleware(req: NextRequest) {
  const has = req.cookies.get("th_session")?.value;
  if (!has) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/admin/:path*", "/judge/:path*", "/invitations/:path*"] };
