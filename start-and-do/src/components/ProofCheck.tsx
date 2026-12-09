"use client";

import { useState } from "react";
import { imageTypes, maxImageSize, requestProof, type ImageType } from "@/lib/ai";

type Mode = "excerpt" | "screenshot";

type ProofCheckProps = {
  goalId: string;
  canUseGrace: boolean;
  onVerified: (review: string, finished: boolean) => void;
  onEffort: (review: string) => void;
  onClose: (reviewed: boolean) => void;
  onRetry: () => void;
};

export function ProofCheck({ goalId, canUseGrace, onVerified, onEffort, onClose, onRetry }: ProofCheckProps) {
  const [mode, setMode] = useState<Mode>("excerpt");
  const [excerpt, setExcerpt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [finished, setFinished] = useState(false);
  const [pending, setPending] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [feedback, setFeedback] = useState<{ review: string; text: string } | null>(null);
  const [message, setMessage] = useState("");

  async function check() {
    if (pending || (mode === "excerpt" ? !excerpt.trim() : !file)) return;
    setPending(true);
    setMessage("");
    try {
      const evidence = mode === "screenshot" && file
        ? { image: { mimeType: file.type as ImageType, base64: await readImage(file) } }
        : { excerpt: excerpt.trim() };
      const result = await requestProof(goalId, finished, evidence);
      if (result.verdict === "unavailable") {
        setMessage("Proof checks are unavailable. Check your Gemini key in Settings or try again later.");
        return;
      }
      setReviewed(true);
      setExcerpt("");
      setFile(null);
      if (result.verdict === "matches") {
        onVerified(result.review, finished);
      } else {
        setFeedback({ review: result.review, text: result.feedback || "Show one concrete result from the work you did." });
      }
    } catch (error) {
      setMessage(error instanceof Error && error.name !== "TimeoutError"
        ? error.message : "The proof check timed out. You can try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel proof-review" aria-label="Verify your work">
      {feedback ? (
        <div className="stack">
          <div role="status">
            <h2 className="saved-title">Not quite there yet</h2>
            <p className="hint">{feedback.text}</p>
          </div>
          <p className="hint">{canUseGrace
            ? "Come back tomorrow to save today as Effort Logged. Your workday count stays the same."
            : "You used a grace day yesterday. Only a completed action today can keep your streak."}</p>
          <div className="split">
            <button type="button" className="secondary-btn" onClick={() => { setFeedback(null); setMessage(""); onRetry(); }}>Try again</button>
            <button type="button" className="secondary-btn" onClick={() => onEffort(feedback.review)}>Come back tomorrow</button>
          </div>
        </div>
      ) : (
        <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          void check();
        }}>
          <p className="hint">Gemini checks the excerpt or screenshot before workday credit is awarded.</p>
          <div className="chip-row" aria-label="Evidence type">
            {(["excerpt", "screenshot"] as const).map((item) => (
              <button type="button" className="chip" key={item} aria-pressed={mode === item} disabled={pending}
                onClick={() => {
                  setMode(item);
                  setExcerpt("");
                  setFile(null);
                  setMessage("");
                }}>
                {item === "excerpt" ? "Paste an excerpt" : "Add a screenshot"}
              </button>
            ))}
          </div>
          {mode === "excerpt" ? (
            <label className="proof-field">
              <span>Excerpt</span>
              <textarea className="ask-input" value={excerpt} maxLength={4000} rows={3} disabled={pending}
                onChange={(event) => setExcerpt(event.target.value)} />
            </label>
          ) : (
            <label className="proof-field">
              <span>Screenshot up to 2 MB</span>
              <input type="file" accept={imageTypes.join(",")} disabled={pending} onChange={(event) => {
                const selected = event.target.files?.[0];
                if (!selected || !imageTypes.some((type) => selected.type === type) || selected.size > maxImageSize) {
                  setFile(null);
                  setMessage(selected ? "Choose a PNG, JPEG, or WebP up to 2 MB." : "");
                  event.target.value = "";
                  return;
                }
                setMessage("");
                setFile(selected);
              }} />
            </label>
          )}
          <label className="proof-option">
            <input type="checkbox" checked={finished} disabled={pending} onChange={(event) => setFinished(event.target.checked)} />
            This finishes my goal
          </label>
          {message && <p className="hint" role="status">{message}</p>}
          <div className="split">
            <button type="submit" className="secondary-btn" disabled={pending || (mode === "excerpt" ? !excerpt.trim() : !file)}>
              {pending ? "Checking…" : "Check proof"}
            </button>
            <button type="button" className="secondary-btn" onClick={() => onClose(reviewed)} disabled={pending}>Back to goal</button>
          </div>
        </form>
      )}
    </section>
  );
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const encoded = typeof reader.result === "string" && reader.result.split(",")[1];
      if (encoded) resolve(encoded);
      else reject(new Error("Couldn’t read the screenshot."));
    };
    reader.onerror = () => reject(new Error("Couldn’t read the screenshot."));
    reader.readAsDataURL(file);
  });
}
