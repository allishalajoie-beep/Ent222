import StudentSidebar from "@/components/StudentSidebar";
import { getServerAuthContext } from "@/lib/auth-server";
import { homePathForRole } from "@/lib/routing";
import { redirect } from "next/navigation";

export default async function StudentAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getServerAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  if (ctx.profile.role !== "student" && ctx.profile.role !== "normaluser") {
    redirect(homePathForRole(ctx.profile.role));
  }

  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <StudentSidebar role={ctx.profile.role} />
        <section className="flex-1 px-10 py-10">{children}</section>
      </div>
    </main>
  );
}