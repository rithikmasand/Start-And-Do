import { getGeminiKey } from "@/lib/gemini-key";
import { browserTimezone, type ProofVerdict } from "@/lib/progress";
import type { Step } from "@/lib/suggestions";

export type SuggestionMove = "start" | "smaller" | "next";
export const imageTypes = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageType = (typeof imageTypes)[number];
export const maxImageSize = 2 * 1024 * 1024;

export type ProofEvidence = { excerpt: string } | { image: { mimeType: ImageType; base64: string } };

type ProofCheckResult = { verdict: ProofVerdict; review: string; feedback: string } | { verdict: "unavailable" };

function geminiHeaders() {
  const headers = new Headers({ "Content-Type": "application/json" });
  const key = getGeminiKey();
  if (key) headers.set("X-Start-And-Do-Gemini-Key", key);
  return headers;
}

export async function requestSuggestion(input: {
  goalId: string;
  goal: string;
  currentStep: string;
  move: SuggestionMove;
}): Promise<Step | null> {
  try {
    const response = await fetch("/api/progress/suggestion", {
      method: "POST",
      headers: geminiHeaders(),
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(9_000),
    });
    if (!response.ok) return null;
    const { step } = await response.json();
    return typeof step?.action === "string" && step.action.trim() && typeof step.doneWhen === "string"
      ? step : null;
  } catch {
    return null;
  }
}

export async function requestProof(
  goalId: string, finishGoal: boolean, evidence: ProofEvidence,
): Promise<ProofCheckResult> {
  const response = await fetch("/api/progress/proof", {
    method: "POST",
    headers: geminiHeaders(),
    body: JSON.stringify({ goalId, finishGoal, timezone: browserTimezone(), ...evidence }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(typeof details.detail === "string" ? details.detail : "The proof check failed.");
  }
  const { verdict, review, feedback } = await response.json();
  return (verdict === "matches" || verdict === "unclear") && typeof review === "string"
    ? { verdict, review, feedback: typeof feedback === "string" ? feedback : "" }
    : { verdict: "unavailable" };
}
