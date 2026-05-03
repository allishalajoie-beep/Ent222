import { isStudentLikeRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const QWEN_ENDPOINT =
  "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

type AnalysisResponse = {
  summary: string;
  mood: string;
  riskLevel: "low" | "medium" | "high";
  suggestions: string[];
};

export async function POST(request: Request) {
  try {
    const { content } = await request.json();
    const journalContent = typeof content === "string" ? content.trim() : "";

    if (!journalContent) {
      return Response.json({ error: "content is required" }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ error: "sign_in_required" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.role || !isStudentLikeRole(profile.role)) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }

    const apiKey = process.env.QWEN_API_KEY;
    const model = process.env.QWEN_MODEL ?? "qwen-plus";
    if (!apiKey) {
      return Response.json({ error: "QWEN_API_KEY is missing" }, { status: 500 });
    }

    const prompt = `Analyze this student's journal entry and return strictly valid JSON with keys:
- summary (string, concise)
- mood (string)
- riskLevel ("low" | "medium" | "high")
- suggestions (string array, 3 items max)

Journal:
${journalContent}`;

    const aiResponse = await fetch(QWEN_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content:
              "You are a supportive school counselor assistant. Do not provide diagnosis. Use careful, non-alarming language.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!aiResponse.ok) {
      const details = await aiResponse.text();
      return Response.json({ error: "ai_provider_error", details }, { status: 502 });
    }

    const data = await aiResponse.json();
    const raw = data?.choices?.[0]?.message?.content;
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
      return Response.json({ error: "empty_ai_reply" }, { status: 502 });
    }

    let parsed: AnalysisResponse | null = null;
    try {
      parsed = JSON.parse(text) as AnalysisResponse;
    } catch {
      const jsonStart = text.indexOf("{");
      const jsonEnd = text.lastIndexOf("}");
      if (jsonStart >= 0 && jsonEnd > jsonStart) {
        parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as AnalysisResponse;
      }
    }

    if (!parsed) {
      return Response.json({ error: "invalid_ai_json" }, { status: 502 });
    }

    return Response.json({
      summary: parsed.summary ?? "No summary generated.",
      mood: parsed.mood ?? "Unknown",
      riskLevel:
        parsed.riskLevel === "high" || parsed.riskLevel === "medium"
          ? parsed.riskLevel
          : "low",
      suggestions: Array.isArray(parsed.suggestions)
        ? parsed.suggestions.filter((item) => typeof item === "string").slice(0, 3)
        : [],
    });
  } catch {
    return Response.json({ error: "internal_error" }, { status: 500 });
  }
}
