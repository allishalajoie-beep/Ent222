"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthContext, isStudentLikeRole } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

type ResourceRow = {
  id: string;
  title: string;
  url: string;
  resource_type: string | null;
};

export default function StudentResourcesView() {
  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [teacherName, setTeacherName] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setHint("");
    try {
      const supabase = getSupabaseClient();
      const ctx = await getAuthContext(supabase);
      if (!ctx || !isStudentLikeRole(ctx.profile.role)) {
        setHint("Student only.");
        return;
      }

      if (!ctx.linkedTeacherId) {
        setRows([]);
        setTeacherName(null);
        setHint(
          ctx.profile.role === "normaluser"
            ? "Normal user accounts do not use connections. Teacher resources are unavailable."
            : "No teacher linked yet. Ask your teacher to connect using your identity code under Connections.",
        );
        return;
      }

      const { data: teacher } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", ctx.linkedTeacherId)
        .maybeSingle();

      setTeacherName(teacher?.full_name ?? "Your teacher");

      const { data, error } = await supabase
        .from("teacher_resources")
        .select("id, title, url, resource_type")
        .eq("teacher_id", ctx.linkedTeacherId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setRows((data ?? []) as ResourceRow[]);
    } catch {
      setHint("Could not load resources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <p className="text-xl text-[#6d655c]">Loading…</p>;
  }

  return (
    <div>
      <h1 className="text-5xl font-semibold">Resources</h1>
      <p className="mt-2 text-lg text-[#6d655c]">
        Links shared by {teacherName ?? "your teacher"}.
      </p>

      {hint ? (
        <p className="mt-6 rounded-2xl bg-[#fff8ef] px-4 py-3 text-[#6d655c]">
          {hint}
        </p>
      ) : null}

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        {rows.map((r) => (
          <div
            key={r.id}
            className="rounded-3xl border border-[#c9beb1] bg-white p-6"
          >
            <h2 className="text-2xl font-semibold">{r.title}</h2>
            <p className="mt-2 text-[#6d655c]">
              {r.resource_type || "Link"}
            </p>
            <a
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block rounded-2xl bg-[#3f362e] px-4 py-2 text-white"
            >
              Open
            </a>
          </div>
        ))}
      </div>

      {!hint && rows.length === 0 ? (
        <p className="mt-8 text-[#6d655c]">Your teacher has not added links yet.</p>
      ) : null}
    </div>
  );
}
