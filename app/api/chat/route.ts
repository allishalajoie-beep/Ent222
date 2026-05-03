import { createClient } from "@/lib/supabase/server";
import { isStudentLikeRole } from "@/lib/auth";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

const QWEN_ENDPOINT =
  "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

function toTextStream(upstream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.getReader();

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;

            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;

            try {
              const parsed = JSON.parse(payload);
              const delta =
                parsed?.choices?.[0]?.delta?.content ??
                parsed?.choices?.[0]?.message?.content ??
                "";
              if (typeof delta === "string" && delta.length > 0) {
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Ignore malformed chunks from upstream stream.
            }
          }
        }
      } catch (error) {
        controller.error(error);
        return;
      } finally {
        reader.releaseLock();
      }

      controller.close();
    },
  });
}

export async function POST(request: Request) {
  try {
    const { message, history } = await request.json();
    const userMessage = typeof message === "string" ? message.trim() : "";

    if (!userMessage) {
      return Response.json({ error: "message is required" }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ error: "sign_in_required" }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (!profile?.role || !isStudentLikeRole(profile.role)) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }

    const apiKey = process.env.QWEN_API_KEY;
    const model = process.env.QWEN_MODEL ?? "qwen-plus";

    if (!apiKey) {
      return Response.json({ error: "QWEN_API_KEY is missing" }, { status: 500 });
    }

    const safeHistory: ChatMessage[] = Array.isArray(history)
      ? history
          .filter(
            (item): item is ChatMessage =>
              item &&
              (item.role === "user" ||
                item.role === "assistant" ||
                item.role === "system") &&
              typeof item.content === "string" &&
              item.content.trim().length > 0,
          )
          .slice(-10)
      : [];

    const messages: ChatMessage[] = [
      {
        role: "system",
        content:
          "You are a supportive AI assistant for students. Keep responses concise, kind, and practical.",
      },
      ...safeHistory,
      { role: "user", content: userMessage },
    ];

    const aiResponse = await fetch(QWEN_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        stream: true,
      }),
    });

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      return Response.json(
        { error: "ai_provider_error", details: errorText },
        { status: 502 },
      );
    }

    if (!aiResponse.body) {
      return Response.json({ error: "empty_ai_stream" }, { status: 502 });
    }

    return new Response(toTextStream(aiResponse.body), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch {
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}