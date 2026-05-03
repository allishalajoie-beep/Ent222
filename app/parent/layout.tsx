import ParentSidebar from "@/components/ParentSidebar";

export default function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <ParentSidebar />
        <section className="flex-1 px-10 py-10">{children}</section>
      </div>
    </main>
  );
}
