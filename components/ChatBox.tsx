"use client";

import { useRef, useState } from "react";
import { isStudentLikeRole } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { publishTranscript } from "@/lib/transcriptBroadcast";

type Message = {
  role: "user" | "assistant";
  content: string;
};

const ASSISTANT_INTERIM_MS = 220;

export default function ChatBox({ messages }: { messages: Message[] }) {
  const [chatMessages, setChatMessages] = useState<Message[]>(messages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const lastInterimSentAt = useRef(0);

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    setLoading(true);

    try {
      const supabase = getSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error("sign_in");
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!profile?.role || !isStudentLikeRole(profile.role)) {
        throw new Error("not_student");
      }

      const userMessage: Message = { role: "user", content: text };
      const nextMessages = [...chatMessages, userMessage];
      setChatMessages(nextMessages);
      setInput("");

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          history: chatMessages.slice(-10),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("chat_api_failed");
      }

      const aiMessageIndex = nextMessages.length;
      setChatMessages([...nextMessages, { role: "assistant", content: "" }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let aiReply = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        aiReply += decoder.decode(value, { stream: true });
        const streamingReply = aiReply;
        setChatMessages((prev) =>
          prev.map((msg, index) =>
            index === aiMessageIndex
              ? { ...msg, content: streamingReply || "..." }
              : msg,
          ),
        );
      }

      aiReply = aiReply.trim();
      if (!aiReply) {
        throw new Error("empty_ai_reply");
      }

      setChatMessages((prev) =>
        prev.map((msg, index) =>
          index === aiMessageIndex ? { ...msg, content: aiReply } : msg,
        ),
      );

      const { error } = await supabase.from("messages").insert([
        { role: "user", content: text, student_id: user.id },
        { role: "assistant", content: aiReply, student_id: user.id },
      ]);
      if (error) throw error;
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, something went wrong.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-3xl border border-[#c9beb1] bg-white p-6">
      <div className="space-y-4">
        {chatMessages.map((msg, index) => (
          <div
            key={index}
            className={`max-w-[75%] rounded-2xl px-4 py-3 ${
              msg.role === "user"
                ? "ml-auto bg-[#3f362e] text-white"
                : "bg-[#f2ece4] text-[#1e1b18]"
            }`}
          >
            {msg.content}
          </div>
        ))}
      </div>

      <div className="mt-6 flex gap-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              handleSend();
            }
          }}
          placeholder="Type a message..."
          className="flex-1 rounded-2xl border border-[#c9beb1] px-4 py-3 outline-none"
        />

        <button
          onClick={handleSend}
          disabled={loading}
          className="rounded-2xl bg-[#3f362e] px-5 py-3 text-white disabled:opacity-60"
        >
          {loading ? "Sending..." : "Send"}
        </button>
      </div>
    </div>
  );
}
