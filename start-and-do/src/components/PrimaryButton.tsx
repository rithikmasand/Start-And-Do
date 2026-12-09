"use client";

import { useState } from "react";

type PrimaryButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
};

export function PrimaryButton({ children, onClick, type = "button", disabled = false }: PrimaryButtonProps) {
  const [point, setPoint] = useState({ x: 40, y: 24 });
  const [hot, setHot] = useState(false);

  function track(event: React.PointerEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPoint({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
  }

  return (
    <button
      type={type}
      className="primary-btn"
      disabled={disabled}
      data-hot={hot ? "true" : "false"}
      style={{ "--x": `${point.x}px`, "--y": `${point.y}px` } as React.CSSProperties}
      onClick={onClick}
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse" || disabled) return;
        track(event);
        setHot(true);
      }}
      onPointerMove={(event) => {
        if (!hot || event.pointerType !== "mouse") return;
        track(event);
      }}
      onPointerLeave={() => setHot(false)}
    >
      <span className="primary-btn__bloom" aria-hidden="true" />
      <span className="primary-btn__label">{children}</span>
    </button>
  );
}
