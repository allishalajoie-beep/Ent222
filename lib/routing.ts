import type { UserRole } from "@/lib/auth";

export const HOME_PATH: Record<UserRole, string> = {
  teacher: "/students",
  student: "/student-app/chat",
  normaluser: "/student-app/chat",
  parent: "/parent",
};

export function homePathForRole(role: UserRole): string {
  return HOME_PATH[role];
}

/** Route prefixes reserved for each role (bindings is shared). */
export const TEACHER_ROUTE_PREFIXES = [
  "/students",
  "/resources",
  "/assign-skills",
  "/settings",
  "/journal",
] as const;

export const STUDENT_ROUTE_PREFIX = "/student-app";
export const PARENT_ROUTE_PREFIX = "/parent";

export function isTeacherRoute(pathname: string): boolean {
  return TEACHER_ROUTE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function isStudentRoute(pathname: string): boolean {
  return (
    pathname === STUDENT_ROUTE_PREFIX ||
    pathname.startsWith(`${STUDENT_ROUTE_PREFIX}/`)
  );
}

export function isParentRoute(pathname: string): boolean {
  return (
    pathname === PARENT_ROUTE_PREFIX ||
    pathname.startsWith(`${PARENT_ROUTE_PREFIX}/`)
  );
}

/** Avoid open redirects after login; only allow same-origin paths. */
export function safeInternalPath(next: string | null, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return fallback;
  }
  return next;
}
