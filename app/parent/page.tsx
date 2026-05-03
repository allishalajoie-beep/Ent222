import Link from "next/link";
import { getServerAuthContext } from "@/lib/auth-server";
import { redirect } from "next/navigation";
import { homePathForRole } from "@/lib/routing";

export default async function ParentHomePage() {
  const ctx = await getServerAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.profile.role !== "parent") {
    redirect(homePathForRole(ctx.profile.role));
  }

  const n = ctx.childStudentIds.length;

  return (
    <div>
      <h1 className="text-5xl font-semibold">Parent home</h1>
      <p className="mt-4 max-w-xl text-xl text-[#6d655c]">
        You are signed in as a parent. Here you can review connections and stay
        aligned with your child&apos;s support team.
      </p>

      <div className="mt-10 rounded-3xl border border-[#c9beb1] bg-white p-6">
        <p className="text-lg">
          Linked children:{" "}
          <span className="font-semibold text-[#3f362e]">{n}</span>
        </p>
        <p className="mt-4 text-[#6d655c]">
          Use Connections to link your child with their identity code and see
          their teacher once the teacher has linked them too.
        </p>
        <Link
          href="/bindings"
          className="mt-6 inline-block rounded-2xl bg-[#3f362e] px-5 py-3 text-white"
        >
          Open Connections
        </Link>
      </div>
    </div>
  );
}
