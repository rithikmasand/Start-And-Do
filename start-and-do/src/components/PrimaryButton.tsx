"use client";

type PrimaryButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
};

export function PrimaryButton({ children, onClick, type = "button", disabled = false }: PrimaryButtonProps) {
  function track(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse" || disabled) return;
    const button = event.currentTarget;
    const bounds = button.getBoundingClientRect();
    button.style.setProperty("--button-x", `${event.clientX - bounds.left}px`);
    button.style.setProperty("--button-y", `${event.clientY - bounds.top}px`);
  }

  return (
    <button
      type={type}
      className="primary-btn"
      disabled={disabled}
      onClick={onClick}
      onPointerEnter={track}
      onPointerMove={track}
    >
      <span className="primary-btn__bloom" aria-hidden="true" />
      <span className="primary-btn__label">{children}</span>
    </button>
  );
}
