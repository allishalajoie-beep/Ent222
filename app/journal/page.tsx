import Sidebar from "@/components/Sidebar";
import TeacherJournalView from "@/components/TeacherJournalView";

export default function TeacherJournalPage() {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <Sidebar />
        <section className="flex-1 px-10 py-10">
          <TeacherJournalView />
        </section>
      </div>
    </main>
  );
}
