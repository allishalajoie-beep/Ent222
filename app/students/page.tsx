import Sidebar from "@/components/Sidebar";
import TeacherStudentsView from "@/components/TeacherStudentsView";

export default function StudentsPage() {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <Sidebar />
        <section className="flex-1 px-10 py-10">
          <TeacherStudentsView />
        </section>
      </div>
    </main>
  );
}
