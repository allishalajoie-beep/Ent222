/**
 * Syncs chat assistant text into Live Transcript (same origin, any tab) via BroadcastChannel.
 */

export const TRANSCRIPT_CHANNEL_NAME = "student-support-app-transcript";

export type TranscriptBroadcast =
  | { type: "assistant_reset" }
  | { type: "assistant_interim"; text: string }
  | { type: "assistant_final"; text: string };

let outbound: BroadcastChannel | null = null;

function getOutboundChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!outbound) {
    outbound = new BroadcastChannel(TRANSCRIPT_CHANNEL_NAME);
  }
  return outbound;
}

export function publishTranscript(message: TranscriptBroadcast) {
  getOutboundChannel()?.postMessage(message);
}

export function subscribeTranscript(
  handler: (message: TranscriptBroadcast) => void,
): () => void {
  if (typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  const ch = new BroadcastChannel(TRANSCRIPT_CHANNEL_NAME);
  const onMessage = (ev: MessageEvent<TranscriptBroadcast>) => {
    const data = ev.data;
    if (!data?.type) return;
    handler(data);
  };
  ch.addEventListener("message", onMessage);
  return () => {
    ch.removeEventListener("message", onMessage);
    ch.close();
  };
}
