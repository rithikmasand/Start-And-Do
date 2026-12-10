"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SESSION_KEY = "start-and-do:startup-reveal";

export function StartupReveal() {
  const [visible, setVisible] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
    } catch {
      // The reveal still works when browser storage is unavailable.
    }
    setVisible(true);
  }, []);

  const dismiss = useCallback(() => {
    if (!dialog.current?.open) return;
    dialog.current.close();
    setVisible(false);
    try {
      sessionStorage.setItem(SESSION_KEY, "seen");
    } catch {
      // Closing the reveal does not depend on storage.
    }
  }, []);

  useEffect(() => {
    const modal = dialog.current;
    const player = video.current;
    if (!visible || !modal || !player) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const deadline = window.setTimeout(dismiss, 4500);
    let posterTimer: number | undefined;

    function showPoster() {
      if (!player) return;
      player.pause();
      if (player.hasAttribute("src")) {
        player.removeAttribute("src");
        player.load();
      }
      posterTimer ??= window.setTimeout(dismiss, 650);
    }

    function handleMotionChange(event: MediaQueryListEvent) {
      if (event.matches) showPoster();
    }

    let active = true;
    modal.showModal();
    motion.addEventListener("change", handleMotionChange);
    if (motion.matches) {
      showPoster();
    } else {
      player.src = "/brand/orbit-reveal.webm";
      void player.play().catch(() => {
        if (active) showPoster();
      });
    }

    return () => {
      active = false;
      window.clearTimeout(deadline);
      window.clearTimeout(posterTimer);
      motion.removeEventListener("change", handleMotionChange);
      player.pause();
      player.removeAttribute("src");
      player.load();
      if (modal.open) modal.close();
    };
  }, [visible, dismiss]);

  if (!visible) return null;

  return (
    <dialog
      ref={dialog}
      className="startup-reveal"
      aria-label="Start and Do introduction"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <video
        ref={video}
        className="startup-reveal__logo"
        poster="/brand/first-unlock.webp"
        preload="none"
        muted
        playsInline
        aria-hidden="true"
        onEnded={dismiss}
      />
      <button className="startup-reveal__skip" type="button" onClick={dismiss}>Skip intro</button>
    </dialog>
  );
}
