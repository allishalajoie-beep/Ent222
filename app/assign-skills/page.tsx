import Sidebar from "@/components/Sidebar";

const skills = [
  "Emotional regulation",
  "Self-awareness",
  "Mindfulness",
  "Social confidence",
  "Focus habits",
];

export default function AssignSkillsPage() {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="flex-1 px-10 py-10">
          <h1 className="text-5xl font-semibold">Assign Skills</h1>

          <div className="mt-8 rounded-3xl border border-[#c9beb1] bg-white p-6">
            <h2 className="text-2xl font-semibold">Available skills</h2>

            <div className="mt-6 flex flex-wrap gap-3">
              {skills.map((skill) => (
                <button
                  key={skill}
                  className="rounded-full border border-[#5f564e] px-5 py-3"
                >
                  {skill}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}