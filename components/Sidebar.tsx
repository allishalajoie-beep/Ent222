import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";

const navItems = [
  { href: "/students", label: "Students", icon: "🎓" },
  { href: "/resources", label: "Resources", icon: "📚" },
  { href: "/journal", label: "Journal", icon: "📔" },
  { href: "/assign-skills", label: "Assign Skills", icon: "📝" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
  { href: "/bindings", label: "Connections", icon: "🔗" },
];

export default function Sidebar() {
  return (
    <aside className="flex w-[230px] shrink-0 flex-col justify-between border-r border-[#d8cec2] bg-[#eadfce]">
      <div>
        <div className="flex flex-col items-center px-6 pt-8">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f7c5d5] text-3xl">
            👾
          </div>
          <h2 className="text-center text-[22px] font-semibold leading-8">
            Student Support
            <br />
            mode
          </h2>

          <button className="mt-6 rounded-full border border-[#6b6258] px-5 py-2 text-sm font-medium hover:bg-white/40">
            Switch to Self-care
          </button>
        </div>

        <nav className="mt-8 px-5">
          <div className="space-y-3">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex w-full items-center gap-3 rounded-2xl px-4 py-4 text-left hover:bg-white/60"
              >
                <span className="text-xl">{item.icon}</span>
                <span className="text-lg">{item.label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>

      <div className="border-t border-[#d8cec2] px-5 py-6">
        <button className="mb-6 w-full rounded-full bg-[#f5be43] px-5 py-4 text-lg font-medium text-[#3a2b06] hover:brightness-95">
          Share with a colleague
        </button>

        <div className="space-y-4 text-lg">
          <Link
            href="/settings"
            className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-white/50"
          >
            <span>⚙️</span>
            <span>Settings</span>
          </Link>
          <LogoutButton className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left text-lg text-[#6d35c7] hover:bg-white/50 disabled:opacity-60">
            <span>↪</span>
            <span>Log out</span>
          </LogoutButton>
        </div>
      </div>
    </aside>
  );
}