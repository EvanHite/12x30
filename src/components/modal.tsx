"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { CloseIcon } from "./icons";

/** Native <dialog> as a modal: focus trap, Esc and backdrop click close it. */
export function Modal({
  title,
  description,
  initialFocus,
  onClose,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  initialFocus?: RefObject<HTMLElement | null>;
  onClose: (() => void) | undefined;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (d && !d.open) {
      d.showModal();
      initialFocus?.current?.focus({ preventScroll: true });
    }
    return () => {
      d?.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [initialFocus]);

  return (
    <dialog
      ref={ref}
      className={`dlg ${className}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onMouseDown={(e) => {
        // The dialog box itself has no padding, so a press on the dialog element is a press on the backdrop.
        if (e.target === ref.current) onClose?.();
      }}
    >
      <div className="dlg-body">
        <div className="dlg-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="iconbtn" onClick={onClose} disabled={!onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        {description && <p className="dlg-note" id={descriptionId}>{description}</p>}
        {children}
      </div>
    </dialog>
  );
}
