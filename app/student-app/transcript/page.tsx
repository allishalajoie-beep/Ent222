import LiveTranscriptPanel from "@/components/LiveTranscriptPanel";

export default function StudentTranscriptPage() {
  return (
    <div>
      <h1 className="text-5xl font-semibold">Live Transcript</h1>
      <div className="mt-8">
        <LiveTranscriptPanel />
      </div>
    </div>
  );
}
