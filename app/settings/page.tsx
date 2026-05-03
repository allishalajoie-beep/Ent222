import Sidebar from "@/components/Sidebar";

export default function SettingsPage() {
  return (
    <main className="min-h-screen bg-[#f4ede4]">
      <div className="flex min-h-screen">
        <Sidebar />

        <section className="flex-1 px-10 py-10">
          <h1 className="text-5xl font-semibold">Settings</h1>

          <div className="mt-8 space-y-6 rounded-3xl border border-[#c9beb1] bg-white p-6">
            <div>
              <label className="block text-lg font-medium">School name</label>
              <input
                className="mt-2 w-full rounded-2xl border border-[#c9beb1] px-4 py-3"
                defaultValue="Alongside Demo School"
              />
            </div>

            <div>
              <label className="block text-lg font-medium">Notification email</label>
              <input
                className="mt-2 w-full rounded-2xl border border-[#c9beb1] px-4 py-3"
                defaultValue="support@school.edu"
              />
            </div>

            <button className="rounded-2xl bg-[#3f362e] px-5 py-3 text-white">
              Save settings
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}