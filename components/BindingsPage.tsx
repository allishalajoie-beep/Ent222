"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AuthContext, UserRole } from "@/lib/auth";
import { getAuthContext } from "@/lib/auth";
import { homePathForRole } from "@/lib/routing";
import { getSupabaseClient } from "@/lib/supabaseClient";

type ProfileName = { id: string; full_name: string | null; role: UserRole };

export default function BindingsPage() {
  const [ctx, setCtx] = useState<AuthContext | null | undefined>(undefined);
  const [codeInput, setCodeInput] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [unbindingStudentId, setUnbindingStudentId] = useState<string | null>(null);
  const [studentLinked, setStudentLinked] = useState<{
    teacher: ProfileName | null;
    parent: ProfileName | null;
  } | null>(null);
  const [teacherStudents, setTeacherStudents] = useState<ProfileName[]>([]);
  const [parentChildren, setParentChildren] = useState<ProfileName[]>([]);
  const [parentTeachers, setParentTeachers] = useState<ProfileName[]>([]);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    const c = await getAuthContext(supabase);
    setCtx(c);

    if (!c) return;

    if (c.profile.role === "student") {
      const ids: string[] = [];
      if (c.linkedTeacherId) ids.push(c.linkedTeacherId);
      if (c.linkedParentId) ids.push(c.linkedParentId);
      if (ids.length === 0) {
        setStudentLinked({ teacher: null, parent: null });
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("id", ids);
      const map = Object.fromEntries(
        (data ?? []).map((p) => [p.id as string, p as ProfileName]),
      );
      setStudentLinked({
        teacher: c.linkedTeacherId ? map[c.linkedTeacherId] ?? null : null,
        parent: c.linkedParentId ? map[c.linkedParentId] ?? null : null,
      });
      setTeacherStudents([]);
      setParentChildren([]);
      setParentTeachers([]);
      return;
    }

    if (c.profile.role === "teacher") {
      setStudentLinked(null);
      setParentChildren([]);
      setParentTeachers([]);
      if (c.studentIds.length === 0) {
        setTeacherStudents([]);
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("id", c.studentIds);
      setTeacherStudents((data ?? []) as ProfileName[]);
      return;
    }

    if (c.profile.role === "parent") {
      setStudentLinked(null);
      setTeacherStudents([]);
      if (c.childStudentIds.length === 0) {
        setParentChildren([]);
        setParentTeachers([]);
        return;
      }
      const { data: kids } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("id", c.childStudentIds);

      setParentChildren((kids ?? []) as ProfileName[]);

      const teacherIds: string[] = [];
      for (const sid of c.childStudentIds) {
        const { data: rel } = await supabase
          .from("relationships")
          .select("teacher_id")
          .eq("student_id", sid)
          .maybeSingle();
        if (rel?.teacher_id) teacherIds.push(rel.teacher_id as string);
      }
      const uniqueTeachers = [...new Set(teacherIds)];
      if (uniqueTeachers.length === 0) {
        setParentTeachers([]);
        return;
      }
      const { data: trows } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("id", uniqueTeachers);
      setParentTeachers((trows ?? []) as ProfileName[]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleBindTeacher() {
    if (!codeInput.trim()) return;
    setLoading(true);
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc("bind_teacher_to_student", {
        p_student_identity_code: codeInput.trim(),
      });
      if (error) throw error;
      setMessage("Linked to student successfully.");
      setCodeInput("");
      await load();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : "Could not link.");
    } finally {
      setLoading(false);
    }
  }

  async function handleBindParent() {
    if (!codeInput.trim()) return;
    setLoading(true);
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc("bind_parent_to_student", {
        p_student_identity_code: codeInput.trim(),
      });
      if (error) throw error;
      setMessage("Linked to your child successfully.");
      setCodeInput("");
      await load();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : "Could not link.");
    } finally {
      setLoading(false);
    }
  }

  async function copyCode(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Identity code copied.");
    } catch {
      setMessage("Could not copy.");
    }
  }

  async function handleUnbindStudent(studentId: string) {
    if (!ctx || ctx.profile.role !== "teacher") return;
    setUnbindingStudentId(studentId);
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      const { error: rpcError } = await supabase.rpc("unbind_teacher_from_student", {
        p_student_id: studentId,
      });

      if (rpcError) {
        const { error: updateError } = await supabase
          .from("relationships")
          .update({ teacher_id: null, updated_at: new Date().toISOString() })
          .eq("student_id", studentId)
          .eq("teacher_id", ctx.userId);

        if (updateError) throw rpcError;
      }

      setMessage("Student unlinked successfully.");
      await load();
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : "Could not unlink student.");
    } finally {
      setUnbindingStudentId(null);
    }
  }

  if (ctx === undefined) {
    return (
      <div className="rounded-3xl border border-[#c9beb1] bg-white p-8">
        <p className="text-[#6d655c]">Loading…</p>
      </div>
    );
  }

  if (!ctx) {
    return (
      <div className="rounded-3xl border border-[#c9beb1] bg-white p-8">
        <p className="text-red-600">Please sign in.</p>
      </div>
    );
  }

  const role = ctx.profile.role;

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <Link
        href={homePathForRole(ctx.profile.role)}
        className="inline-block text-sm font-medium text-[#6d35c7] hover:underline"
      >
        ← Back to your home
      </Link>
      <div>
        <h1 className="text-4xl font-semibold">Connections</h1>
        <p className="mt-2 text-lg text-[#6d655c]">
          Share your identity code or enter someone else&apos;s code to link
          accounts. One student can have one teacher and one parent linked in
          the system.
        </p>
      </div>

      <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
        <h2 className="text-xl font-semibold">Your identity code</h2>
        <p className="mt-2 text-[#6d655c]">
          Others use this code to connect with you (depending on their role).
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <code className="rounded-2xl bg-[#f2ece4] px-4 py-3 font-mono text-lg">
            {ctx.profile.identity_code}
          </code>
          <button
            type="button"
            onClick={() => copyCode(ctx.profile.identity_code)}
            className="rounded-2xl border border-[#c9beb1] px-4 py-3 text-sm font-medium hover:bg-[#faf7f2]"
          >
            Copy
          </button>
        </div>
      </section>

      {role === "teacher" && (
        <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Link a student</h2>
          <p className="mt-2 text-[#6d655c]">
            Enter a student&apos;s identity code to support them in the app.
          </p>
          <input
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="Student identity code"
            className="mt-4 w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleBindTeacher}
            className="mt-4 rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
          >
            {loading ? "Linking…" : "Link student"}
          </button>
        </section>
      )}

      {role === "parent" && (
        <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Link your child</h2>
          <p className="mt-2 text-[#6d655c]">
            Enter your child&apos;s student identity code. When their teacher
            also links them, you&apos;ll see the teacher listed below.
          </p>
          <input
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="Student identity code"
            className="mt-4 w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleBindParent}
            className="mt-4 rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
          >
            {loading ? "Linking…" : "Link child"}
          </button>
        </section>
      )}

      {role === "student" && studentLinked && (
        <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Who is linked to you</h2>
          <p className="mt-2 text-[#6d655c]">
            Give your code to your teacher and parent so they can add you.
          </p>
          <div className="mt-4 space-y-3 text-[#1e1b18]">
            <p>
              <span className="font-medium">Teacher: </span>
              {studentLinked.teacher
                ? studentLinked.teacher.full_name || "Linked (no name)"
                : "Not linked yet"}
            </p>
            <p>
              <span className="font-medium">Parent: </span>
              {studentLinked.parent
                ? studentLinked.parent.full_name || "Linked (no name)"
                : "Not linked yet"}
            </p>
          </div>
        </section>
      )}

      {role === "teacher" && (
        <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Your students</h2>
          <ul className="mt-4 space-y-2">
            {teacherStudents.length ? (
              teacherStudents.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#faf7f2] px-4 py-3"
                >
                  <span>{s.full_name || "Student"}</span>
                  <button
                    type="button"
                    onClick={() => handleUnbindStudent(s.id)}
                    disabled={unbindingStudentId === s.id}
                    className="rounded-xl border border-[#c9beb1] px-3 py-1.5 text-sm text-[#3f362e] hover:bg-[#f2ece4] disabled:opacity-60"
                  >
                    {unbindingStudentId === s.id ? "Unlinking..." : "Unlink"}
                  </button>
                </li>
              ))
            ) : (
              <li className="text-[#6d655c]">No students linked yet.</li>
            )}
          </ul>
        </section>
      )}

      {role === "parent" && (
        <section className="rounded-3xl border border-[#c9beb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Your children</h2>
          <ul className="mt-4 space-y-2">
            {parentChildren.length ? (
              parentChildren.map((s) => (
                <li
                  key={s.id}
                  className="rounded-2xl bg-[#faf7f2] px-4 py-3"
                >
                  {s.full_name || "Student"}
                </li>
              ))
            ) : (
              <li className="text-[#6d655c]">No children linked yet.</li>
            )}
          </ul>
          <h3 className="mt-6 text-lg font-semibold">
            Teachers connected via your children
          </h3>
          <ul className="mt-2 space-y-2">
            {parentTeachers.length ? (
              parentTeachers.map((t) => (
                <li
                  key={t.id}
                  className="rounded-2xl bg-[#f2ece4] px-4 py-3"
                >
                  {t.full_name || "Teacher"}
                </li>
              ))
            ) : (
              <li className="text-[#6d655c]">
                No teacher visible yet — the teacher must link the student
                first.
              </li>
            )}
          </ul>
        </section>
      )}

      {message ? (
        <p className="text-sm text-[#6d655c]">{message}</p>
      ) : null}
    </div>
  );
}
