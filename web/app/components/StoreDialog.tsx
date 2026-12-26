"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export default function StoreDialog({ title, children, close }: {
  title: string; children: ReactNode; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="store-dialog" aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div>
        <button className="dismiss" type="button" aria-label="閉じる" onClick={close}>×</button>
        {children}
      </div>
    </dialog>
  );
}
