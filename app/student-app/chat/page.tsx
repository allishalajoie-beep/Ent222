import ChatBox from "@/components/ChatBox";

const chatMessages: { role: "user" | "assistant"; content: string }[] = [
  { role: "assistant", content: "Hi, how are you feeling today?" },
  { role: "user", content: "A bit stressed about school." },
  {
    role: "assistant",
    content: "Thanks for sharing. Do you want to talk or try a calming exercise?",
  },
];

export default function StudentChatPage() {
  return (
    <div>
      <h1 className="text-5xl font-semibold">AI Chat</h1>
      <div className="mt-8">
        <ChatBox messages={chatMessages} />
      </div>
    </div>
  );
}