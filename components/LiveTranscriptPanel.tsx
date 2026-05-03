"use client";

import { useEffect, useRef, useState } from "react";

type Speaker = "user" | "robot";

type TranscriptLine = {
  id: string;
  speaker: Speaker;
  text: string;
  at: string;
};

type SpeechRecognitionAlternative = {
  transcript: string;
};

type SpeechRecognitionResult = {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
};

type SpeechRecognitionResultList = {
  length: number;
  [index: number]: SpeechRecognitionResult;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: SpeechRecognitionResultList;
};

type SpeechRecognitionErrorEventLike = {
  error?: string;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

type WindowWithSpeechRecognition = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

export default function LiveTranscriptPanel() {
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const [language, setLanguage] = useState("zh-CN");
  const [speaker, setSpeaker] = useState<Speaker>("user");
  const [interimText, setInterimText] = useState("");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as WindowWithSpeechRecognition).SpeechRecognition ||
        (window as WindowWithSpeechRecognition).webkitSpeechRecognition,
    );

  function nowTimeLabel() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as WindowWithSpeechRecognition).SpeechRecognition ||
      (window as WindowWithSpeechRecognition).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let finalChunk = "";
      let interimChunk = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const text = event.results[i][0]?.transcript ?? "";
        if (!text) continue;
        if (event.results[i].isFinal) {
          finalChunk += text;
        } else {
          interimChunk += text;
        }
      }

      setInterimText(interimChunk.trim());

      if (finalChunk.trim()) {
        const finalized = finalChunk.trim();
        setLines((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            speaker,
            text: finalized,
            at: nowTimeLabel(),
          },
        ]);
        setInterimText("");
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setSpeechError(event?.error ? `语音识别错误: ${event.error}` : "语音识别失败");
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText("");
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
      recognitionRef.current = null;
    };
  }, [language, speaker]);

  useEffect(() => {
    if (!viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [lines, interimText]);

  function toggleListening() {
    if (!recognitionRef.current) return;
    setSpeechError("");
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    recognitionRef.current.start();
    setIsListening(true);
  }

  function clearTranscript() {
    setLines([]);
    setInterimText("");
    setSpeechError("");
  }

  return (
    <div className="rounded-3xl border border-[#c9beb1] bg-[#faf8f5] p-5">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-3xl font-semibold text-[#1e1b18]">Live Transcript</h3>
        <span
          className={`rounded-full px-4 py-2 text-sm font-medium ${
            isListening ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
          }`}
        >
          {isListening ? "Listening" : "Stopped"}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={toggleListening}
          disabled={!speechSupported}
          type="button"
          className="rounded-2xl border border-[#c9beb1] bg-white px-4 py-3 text-sm text-[#3f362e] disabled:opacity-50"
        >
          {!speechSupported
            ? "Voice N/A"
            : isListening
              ? "Stop Subtitle Mic"
              : "Start Subtitle Mic"}
        </button>
        <button
          onClick={() => setSpeaker("user")}
          type="button"
          className={`rounded-2xl px-4 py-3 text-sm ${
            speaker === "user"
              ? "bg-blue-600 text-white"
              : "border border-[#c9beb1] bg-white text-[#3f362e]"
          }`}
        >
          User
        </button>
        <button
          onClick={() => setSpeaker("robot")}
          type="button"
          className={`rounded-2xl px-4 py-3 text-sm ${
            speaker === "robot"
              ? "bg-blue-600 text-white"
              : "border border-[#c9beb1] bg-white text-[#3f362e]"
          }`}
        >
          Robot
        </button>
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className="rounded-2xl border border-[#c9beb1] bg-white px-4 py-3 text-sm text-[#3f362e]"
        >
          <option value="zh-CN">中文</option>
          <option value="en-US">English</option>
          <option value="ja-JP">日本語</option>
          <option value="yue-Hant-HK">粤语</option>
          <option value="ro-RO">Romana</option>
        </select>
        <button
          onClick={clearTranscript}
          type="button"
          className="rounded-2xl bg-[#1f2937] px-4 py-3 text-sm text-white"
        >
          Clear
        </button>
      </div>

      <div className="mt-4 text-sm text-[#61564a]">
        模式: standalone transcript | 当前角色:{" "}
        <span className="font-medium">{speaker}</span> | 当前语言:{" "}
        <span className="font-medium">{language}</span>
      </div>

      {speechError ? <p className="mt-3 text-sm text-red-600">{speechError}</p> : null}

      <div
        ref={viewportRef}
        className="mt-4 h-64 overflow-y-auto rounded-2xl border border-[#dfd5c8] bg-white p-4"
      >
        {lines.length === 0 && !interimText ? (
          <p className="text-sm text-[#9a8f83]">
            Start subtitle mic, choose active speaker (User/Robot), and speak to
            print real-time transcript below.
          </p>
        ) : null}

        {lines.map((line) => (
          <div key={line.id} className="mb-3 text-sm text-[#2f2a25]">
            <span className="mr-2 rounded bg-[#f2ece4] px-2 py-1 text-xs uppercase text-[#61564a]">
              {line.speaker}
            </span>
            <span className="mr-2 text-xs text-[#8f8578]">{line.at}</span>
            <span>{line.text}</span>
          </div>
        ))}

        {interimText ? (
          <div className="text-sm italic text-[#8f8578]">[{speaker}] {interimText}</div>
        ) : null}
      </div>
    </div>
  );
}
