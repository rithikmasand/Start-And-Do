"use client";

import { useEffect, useState } from "react";
import { getGeminiKey, setGeminiKey } from "@/lib/gemini-key";

export function GeminiSettings() {
  const [key, setKey] = useState("");
  const [configured, setConfigured] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => setConfigured(!!getGeminiKey()), []);

  function save(value: string) {
    try {
      setGeminiKey(value);
      setConfigured(!!value);
      setKey("");
      setMessage(value ? "Personal key saved in this browser." : "Personal key removed.");
    } catch {
      setMessage("This browser couldn’t save your key.");
    }
  }

  return (
    <section className="theme-section" aria-labelledby="gemini-settings-title">
      <h3 id="gemini-settings-title">Gemini</h3>
      <p className="hint">
        {configured ? "A personal key is saved for this browser." : "Uses the server key when available."} Your key is sent only when you ask for AI help or a proof check.
      </p>
      <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        const value = key.trim();
        if (!/^[a-zA-Z0-9_-]{1,256}$/.test(value)) {
          setMessage("Paste a valid Gemini API key.");
          return;
        }
        save(value);
      }}>
        <label className="theme-field">
          <span>Gemini API key</span>
          <input className="ask-input" type="password" autoComplete="off" spellCheck={false}
            value={key} maxLength={256} placeholder={configured ? "Paste a replacement key" : "Paste your API key"}
            onChange={(event) => { setKey(event.target.value); setMessage(""); }}
          />
        </label>
        <div className={configured ? "split" : undefined}>
          <button className="secondary-btn" type="submit" disabled={!key.trim()}>Save key</button>
          {configured && <button className="secondary-btn" type="button" onClick={() => save("")}>Remove key</button>}
        </div>
      </form>
      {message && <p className="hint" role="status">{message}</p>}
    </section>
  );
}
