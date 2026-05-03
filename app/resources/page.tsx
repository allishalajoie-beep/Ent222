import Sidebar from "@/components/Sidebar";
import TeacherResourcesView from "@/components/TeacherResourcesView";

export default function ResourcesPage() {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <Sidebar />
        <section className="flex-1 px-10 py-10">
          <TeacherResourcesView />
        </section>
      </div>
    </main>
  );
}
