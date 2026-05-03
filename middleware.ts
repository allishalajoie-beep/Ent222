import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { UserRole } from "@/lib/auth";
import { isStudentLikeRole } from "@/lib/auth";
import {
  homePathForRole,
  isParentRoute,
  isStudentRoute,
  isTeacherRoute,
} from "@/lib/routing";

const PUBLIC_PATHS = new Set(["/login"]);

function mapRole(r: string | undefined): UserRole | null {
  if (
    r === "student" ||
    r === "normaluser" ||
    r === "teacher" ||
    r === "parent"
  ) {
    return r;
  }
  return null;
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const pathname = request.nextUrl.pathname;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname.startsWith("/api")) {
    return supabaseResponse;
  }

  if (!user) {
    if (!PUBLIC_PATHS.has(pathname)) {
      const login = new URL("/login", request.url);
      const pathWithQuery =
        pathname +
        (request.nextUrl.search ? request.nextUrl.search : "");
      login.searchParams.set("next", pathWithQuery);
      return NextResponse.redirect(login);
    }
    return supabaseResponse;
  }

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = mapRole(profileRow?.role as string | undefined);

  if (!role) {
    const login = new URL("/login", request.url);
    return NextResponse.redirect(login);
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(homePathForRole(role), request.url));
  }

  if (pathname === "/dashboard") {
    return NextResponse.redirect(new URL(homePathForRole(role), request.url));
  }

  if (pathname === "/login") {
    return NextResponse.redirect(
      new URL(homePathForRole(role), request.url),
    );
  }

  if (pathname === "/bindings") {
    if (role === "normaluser") {
      return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    }
    return supabaseResponse;
  }

  if (isTeacherRoute(pathname)) {
    if (role !== "teacher") {
      return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    }
    return supabaseResponse;
  }

  if (isStudentRoute(pathname)) {
    if (!isStudentLikeRole(role)) {
      return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    }
    return supabaseResponse;
  }

  if (isParentRoute(pathname)) {
    if (role !== "parent") {
      return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    }
    return supabaseResponse;
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
