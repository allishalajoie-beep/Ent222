import JournalEditor from "@/components/JournalEditor";

export default function StudentJournalPage() {
  return (
    <div>
      <h1 className="text-5xl font-semibold">Journal</h1>
      <div className="mt-8">
        <JournalEditor />
      </div>
    </div>
  );
}