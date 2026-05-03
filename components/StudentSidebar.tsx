"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

const studentNav = [
  { href: "/student-app/chat", label: "Chat" },
  { href: "/student-app/mood", label: "Mood Check-in" },
  { href: "/student-app/journal", label: "Journal" },
  { href: "/student-app/resources", label: "Resources" },
  { href: "/student-app/transcript", label: "Live Transcript" },
  { href: "/bindings", label: "Connections" },
];

export default function StudentSidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const navItems =
    role === "normaluser"
      ? studentNav.filter((item) => item.href !== "/bindings")
      : studentNav;

  return (
    <aside className="w-[220px] shrink-0 border-r border-[#d8cec2] bg-[#f1e8db] p-6">
      <h2 className="text-2xl font-semibold">Student App</h2>

      <div className="mt-6 space-y-3">
        {navItems.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/bindings" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-2xl px-4 py-3 ${
                active
                  ? "bg-[#3f362e] text-white"
                  : "bg-white text-[#1e1b18] hover:bg-[#fff8ef]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="mt-10 border-t border-[#d8cec2] pt-6">
        <LogoutButton className="w-full rounded-2xl border border-[#c9beb1] bg-white px-4 py-3 text-left text-[#3f362e] hover:bg-[#fff8ef] disabled:opacity-60">
          Log out
        </LogoutButton>
      </div>
    </aside>
  );
}
