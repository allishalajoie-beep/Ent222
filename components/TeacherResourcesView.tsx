"use client";

import { useEffect, useState } from "react";
import { getAuthContext } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";

type ResourceRow = {
  id: string;
  title: string;
  url: string;
  resource_type: string | null;
  created_at: string;
};

export default function TeacherResourcesView() {
  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [resourceType, setResourceType] = useState("Video");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const supabase = getSupabaseClient();
      const ctx = await getAuthContext(supabase);
      if (!ctx || ctx.profile.role !== "teacher") {
        if (!cancelled) {
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase
        .from("teacher_resources")
        .select("id, title, url, resource_type, created_at")
        .eq("teacher_id", ctx.userId)
        .order("created_at", { ascending: false });

      if (cancelled) return;

      if (!error && data) {
        setRows(data as ResourceRow[]);
      }
      setLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;

    setStatus("Saving…");
    const supabase = getSupabaseClient();
    const ctx = await getAuthContext(supabase);
    if (!ctx || ctx.profile.role !== "teacher") {
      setStatus("Unauthorized.");
      return;
    }

    const { data, error } = await supabase
      .from("teacher_resources")
      .insert({
        teacher_id: ctx.userId,
        title: title.trim(),
        url: url.trim(),
        resource_type: resourceType.trim() || null,
      })
      .select("id, title, url, resource_type, created_at")
      .single();

    if (error) {
      setStatus(error.message);
      return;
    }

    setStatus("Saved.");
    setTitle("");
    setUrl("");
    setRows((prev) => [data as ResourceRow, ...prev]);
  }

  async function handleDelete(id: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("teacher_resources").delete().eq("id", id);
    if (error) {
      setStatus(error.message);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  if (loading) {
    return <p className="text-xl text-[#6d655c]">Loading…</p>;
  }

  return (
    <div>
      <h1 className="text-5xl font-semibold">Resources</h1>
      <p className="mt-2 text-lg text-[#6d655c]">
        Share links (videos, guides, activities) with students who are linked to
        you.
      </p>

      <form
        onSubmit={handleAdd}
        className="mt-8 rounded-3xl border border-[#c9beb1] bg-white p-6"
      >
        <h2 className="text-xl font-semibold">Add a link</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Breathing Exercise)"
            className="rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            type="url"
            className="rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
          />
        </div>
        <input
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
          placeholder="Type (Video, Guide, Activity…)"
          className="mt-4 w-full rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none md:max-w-md"
        />
        <button
          type="submit"
          className="mt-4 rounded-2xl bg-[#3f362e] px-5 py-3 text-white"
        >
          Add resource
        </button>
        {status ? (
          <p className="mt-3 text-sm text-[#6d655c]">{status}</p>
        ) : null}
      </form>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <div
            key={r.id}
            className="rounded-3xl border border-[#c9beb1] bg-white p-6"
          >
            <h2 className="text-2xl font-semibold">{r.title}</h2>
            <p className="mt-2 text-[#6d655c]">
              Type: {r.resource_type || "—"}
            </p>
            <a
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-[#6d35c7] underline"
            >
              Open link
            </a>
            <button
              type="button"
              onClick={() => handleDelete(r.id)}
              className="mt-4 block text-sm text-red-600 hover:underline"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 text-[#6d655c]">No resources yet.</p>
      ) : null}
    </div>
  );
}
