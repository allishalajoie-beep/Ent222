import type { SupabaseClient } from "@supabase/supabase-js";

export type UserRole = "student" | "normaluser" | "teacher" | "parent";

export type Profile = {
  id: string;
  role: UserRole;
  full_name: string | null;
  identity_code: string;
};

/**
 * Resolved auth + profile + relationship IDs for the current session.
 * Use on the server via {@link getServerAuthContext}, or pass any Supabase client
 * (e.g. browser client in a Client Component).
 */
export type AuthContext = {
  userId: string;
  email: string | null;
  profile: Profile;
  /** student: linked accounts */
  linkedTeacherId: string | null;
  linkedParentId: string | null;
  /** teacher: bound students */
  studentIds: string[];
  /** parent: bound children */
  childStudentIds: string[];
};

type ProfileRow = {
  id: string;
  role: string;
  full_name: string | null;
  identity_code: string;
};

function mapRole(role: string): UserRole | null {
  if (
    role === "student" ||
    role === "normaluser" ||
    role === "teacher" ||
    role === "parent"
  ) {
    return role;
  }
  return null;
}

export function isStudentLikeRole(role: UserRole): boolean {
  return role === "student" || role === "normaluser";
}

/**
 * Load role and related user IDs for the signed-in user.
 * Returns null if there is no session or no profile row.
 */
export async function getAuthContext(
  supabase: SupabaseClient,
): Promise<AuthContext | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: row, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, full_name, identity_code")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !row) {
    return null;
  }

  const pr = row as ProfileRow;
  const role = mapRole(pr.role);
  if (!role) {
    return null;
  }

  const profile: Profile = {
    id: pr.id,
    role,
    full_name: pr.full_name,
    identity_code: pr.identity_code,
  };

  let linkedTeacherId: string | null = null;
  let linkedParentId: string | null = null;
  let studentIds: string[] = [];
  let childStudentIds: string[] = [];

  if (role === "student") {
    const { data: rel } = await supabase
      .from("relationships")
      .select("teacher_id, parent_id")
      .eq("student_id", user.id)
      .maybeSingle();

    linkedTeacherId = rel?.teacher_id ?? null;
    linkedParentId = rel?.parent_id ?? null;
  } else if (role === "normaluser") {
    linkedTeacherId = null;
    linkedParentId = null;
  } else if (role === "teacher") {
    const { data: rows } = await supabase
      .from("relationships")
      .select("student_id")
      .eq("teacher_id", user.id);

    studentIds = rows?.map((r) => r.student_id as string) ?? [];
  } else {
    const { data: rows } = await supabase
      .from("relationships")
      .select("student_id")
      .eq("parent_id", user.id);

    childStudentIds = rows?.map((r) => r.student_id as string) ?? [];
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    profile,
    linkedTeacherId,
    linkedParentId,
    studentIds,
    childStudentIds,
  };
}

/** True if the current user is a teacher allowed to see this student’s rows. */
export function teacherCanAccessStudent(
  ctx: AuthContext,
  studentId: string,
): boolean {
  return (
    ctx.profile.role === "teacher" && ctx.studentIds.includes(studentId)
  );
}

/** True if the current user is a parent of this student. */
export function parentCanAccessStudent(
  ctx: AuthContext,
  studentId: string,
): boolean {
  return (
    ctx.profile.role === "parent" && ctx.childStudentIds.includes(studentId)
  );
}
