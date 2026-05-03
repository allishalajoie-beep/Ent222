import { WebSocketServer } from "ws";

const port = Number(process.env.TRANSCRIPT_WS_PORT ?? 8787);
const wss = new WebSocketServer({ port });

/**
 * Session state:
 * - roomClients: all sockets per session
 * - interimBySpeaker: latest interim transcript by speaker for live rendering
 */
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      roomClients: new Set(),
      interimBySpeaker: new Map(),
    });
  }
  return sessions.get(sessionId);
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function randomId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function resolveSpeaker(inboundSpeaker, source) {
  if (inboundSpeaker === "user" || inboundSpeaker === "robot") {
    return inboundSpeaker;
  }
  if (source === "mic") return "user";
  if (source === "assistant" || source === "robot_audio") return "robot";
  return "user";
}

function emitToSession(session, payload) {
  const serialized = JSON.stringify(payload);
  for (const client of session.roomClients) {
    if (client.readyState === 1) {
      client.send(serialized);
    }
  }
}

wss.on("connection", (socket) => {
  let joinedSessionId = "";

  socket.on("message", (raw) => {
    const data = safeJsonParse(String(raw));
    if (!data?.type) return;

    if (data.type === "join") {
      const sessionId =
        typeof data.sessionId === "string" && data.sessionId.trim()
          ? data.sessionId.trim()
          : "default-session";

      const session = getSession(sessionId);
      session.roomClients.add(socket);
      joinedSessionId = sessionId;

      socket.send(
        JSON.stringify({
          type: "joined",
          sessionId,
          at: nowIso(),
        }),
      );
      return;
    }

    if (!joinedSessionId) return;
    const session = getSession(joinedSessionId);

    if (data.type === "transcript") {
      const text = typeof data.text === "string" ? data.text.trim() : "";
      const speaker = resolveSpeaker(data.speaker, data.source);
      const final = Boolean(data.final);

      if (!text) return;

      if (!final) {
        session.interimBySpeaker.set(speaker, text);
        emitToSession(session, {
          type: "transcript_interim",
          id: randomId(),
          speaker,
          text,
          final: false,
          at: nowIso(),
        });
        return;
      }

      session.interimBySpeaker.delete(speaker);
      emitToSession(session, {
        type: "transcript_final",
        id: randomId(),
        speaker,
        text,
        final: true,
        at: nowIso(),
      });
      return;
    }

    if (data.type === "clear_transcript") {
      session.interimBySpeaker.clear();
      emitToSession(session, {
        type: "transcript_cleared",
        at: nowIso(),
      });
      return;
    }
  });

  socket.on("close", () => {
    if (!joinedSessionId) return;
    const session = sessions.get(joinedSessionId);
    if (!session) return;
    session.roomClients.delete(socket);
    if (session.roomClients.size === 0) {
      sessions.delete(joinedSessionId);
    }
  });
});

console.log(`[transcript-ws] server running on ws://localhost:${port}`);
