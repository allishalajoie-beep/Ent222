"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";

const nav = [
  { href: "/parent", label: "Home" },
  { href: "/bindings", label: "Connections" },
];

export default function ParentSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-[220px] shrink-0 border-r border-[#d8cec2] bg-[#eadfce] p-6">
      <h2 className="text-2xl font-semibold">Family</h2>
      <p className="mt-1 text-sm text-[#6d655c]">Parent view</p>

      <nav className="mt-8 space-y-3">
        {nav.map((item) => {
          const active =
            item.href === "/parent"
              ? pathname === "/parent"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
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
      </nav>

      <div className="mt-10 border-t border-[#d8cec2] pt-6">
        <LogoutButton className="w-full rounded-2xl border border-[#c9beb1] bg-white px-4 py-3 text-left text-[#3f362e] hover:bg-[#fff8ef] disabled:opacity-60">
          Log out
        </LogoutButton>
      </div>
    </aside>
  );
}
