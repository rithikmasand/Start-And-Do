"use client";

import { GeminiSettings } from "@/components/GeminiSettings";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  checkPlayback, DEFAULT_DARKNESS, loadBackground, loadDarkness, MAX_DARKNESS, MAX_VIDEO_SIZE,
  MIN_DARKNESS, removeBackground, saveBackground, saveDarkness, videoFormat,
} from "@/lib/background";

type Video = { url: string; name: string };

export function BackgroundSettings({ rank }: { rank: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const videoUrl = useRef<string | null>(null);
  const [video, setVideo] = useState<Video | null>(null);
  const [motion, setMotion] = useState(false);
  const [darkness, setDarkness] = useState(DEFAULT_DARKNESS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [playbackFailed, setPlaybackFailed] = useState(false);

  function showVideo(blob: Blob | null, name = "") {
    if (videoUrl.current) URL.revokeObjectURL(videoUrl.current);
    videoUrl.current = blob ? URL.createObjectURL(blob) : null;
    setVideo(videoUrl.current ? { url: videoUrl.current, name } : null);
    setPlaybackFailed(false);
  }

  useEffect(() => {
    let alive = true;
    try {
      setDarkness(loadDarkness());
    } catch {
      // Keep the default darkness for browsers that block storage.
    }
    void loadBackground().then((saved) => {
      if (alive && saved) showVideo(saved.blob, saved.name);
    }).catch(() => {
      if (alive) setMessage("Background storage is unavailable in this browser.");
    }).finally(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
      if (videoUrl.current) URL.revokeObjectURL(videoUrl.current);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotion(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  async function upload(file: File) {
    if (busy) return;
    const mime = videoFormat(file);
    if (!mime || !file.size || file.size > MAX_VIDEO_SIZE) {
      setMessage("Choose a non-empty MP4 or WebM up to 64 MB.");
      return;
    }
    setBusy(true);
    setMessage("Checking video…");
    try {
      await checkPlayback(file, mime);
      const blob = file.type ? file : new Blob([file], { type: mime });
      await saveBackground(blob, file.name);
      showVideo(blob, file.name);
      setMessage("Video set and saved in this browser.");
    } catch (error) {
      setMessage(error instanceof Error && error.message.startsWith("This video")
        ? error.message : "Couldn’t save this video. Check your browser’s available storage.");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    try {
      await removeBackground();
      showVideo(null);
      setMessage("Default background restored.");
    } catch {
      setMessage("Couldn’t reset the background. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const showCustomVideo = !!video && motion && !playbackFailed;

  return (
    <>
      <div className="background-layer" data-rank={rank} aria-hidden="true"
        style={{ "--background-scrim": `${darkness}%` } as CSSProperties}>
        {showCustomVideo ? <>
          <video key={video.url} className="background-video object-cover" data-testid="background-video"
            src={video.url} autoPlay loop muted playsInline
            onError={() => {
              setPlaybackFailed(true);
              setMessage("The saved video couldn’t play. The default background is showing.");
            }}
          />
          <div className="background-scrim" />
        </> : <div className="ambient-background" data-static={video && !motion ? "true" : undefined}>
          <div className="ambient-glow" />
          <div className="ambient-grid" />
        </div>}
      </div>

      <button type="button" className="theme-trigger" onClick={() => dialog.current?.showModal()}>
        <span className="theme-trigger__symbol" aria-hidden="true">⚙</span>
        Settings
      </button>

      <dialog ref={dialog} className="theme-dialog" aria-labelledby="theme-title">
        <header className="theme-dialog__header">
          <h2 id="theme-title">Settings</h2>
          <button type="button" className="text-btn" onClick={() => dialog.current?.close()}>Close settings</button>
        </header>
        <section className="theme-section" aria-labelledby="background-title">
          <h3 id="background-title">Background</h3>
          <p className="hint">{video ? `Custom video · ${video.name}` : "Default · ambient motion"}</p>
          <label className="theme-field">
            <span>Upload a background video</span>
            <input type="file" accept="video/mp4,video/webm,.mp4,.webm" disabled={busy || !loaded}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          <p className="hint">MP4 or WebM, up to 64 MB. Saved in this browser.</p>
          {video && <>
            <label className="theme-field">
              <span>Background darkness <output>{darkness}%</output></span>
              <input type="range" min={MIN_DARKNESS} max={MAX_DARKNESS} value={darkness}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setDarkness(value);
                  try { saveDarkness(value); } catch { setMessage("Darkness changed for this visit."); }
                }}
              />
            </label>
            {!motion && <p className="hint">Reduced motion is on. Your video is saved and playback is paused.</p>}
            <button type="button" className="secondary-btn" disabled={busy} onClick={() => void reset()}>
              Reset to default background
            </button>
          </>}
          {message && <p className="hint" role="status">{message}</p>}
        </section>
        <GeminiSettings />
      </dialog>
    </>
  );
}
