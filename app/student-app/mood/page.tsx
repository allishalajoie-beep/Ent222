import MoodSelector from "@/components/MoodSelector";

export default function StudentMoodPage() {
  return (
    <div>
      <h1 className="text-5xl font-semibold">Mood Check-in</h1>
      <div className="mt-8">
        <MoodSelector />
      </div>
    </div>
  );
}