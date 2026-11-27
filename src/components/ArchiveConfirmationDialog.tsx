/** Reusable confirmation dialog for archiving and permanently deleting worlds. */

import { useEffect, useRef } from 'react';
import { Archive, ArrowRight, Trash2, X } from 'lucide-react';
import './ArchiveConfirmationDialog.css';

type Props = {
  open: boolean;
  worldTitle: string;
  onCancel: () => void;
  onConfirm: () => void;
  variant?: 'archive' | 'delete';
  busy?: boolean;
};

export function ArchiveConfirmationDialog({
  open, worldTitle, onCancel, onConfirm, variant = 'archive', busy = false,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const deleteMode = variant === 'delete';
  const titleId = deleteMode ? 'provenance-delete-title' : 'provenance-archive-title';
  const descriptionId = deleteMode ? 'provenance-delete-description' : 'provenance-archive-description';

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement : null;
    cancelRef.current?.focus();
    const keyHandler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!busy) { event.preventDefault(); onCancel(); }
      }
      if (event.key === 'Tab') {
        const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
        if (!buttons.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener('keydown', keyHandler);
    return () => {
      document.removeEventListener('keydown', keyHandler);
      previousFocusRef.current?.focus();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div className="provenance-confirm-backdrop" onMouseDown={event => {
      if (!busy && event.target === event.currentTarget) onCancel();
    }}>
      <section
        ref={dialogRef}
        className={`provenance-confirm-dialog${deleteMode ? ' provenance-confirm-danger' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy}
      >
        <button className="provenance-confirm-close" type="button" onClick={onCancel} disabled={busy} aria-label="Close dialog">
          <X size={18} />
        </button>
        <span className="provenance-confirm-eyebrow">
          {deleteMode ? <Trash2 size={15} /> : <Archive size={15} />}
          {deleteMode ? 'PERMANENT DELETION' : 'YOUR COLLECTION ARCHIVE'}
        </span>
        <h2 id={titleId}>
          {deleteMode ? <>Erase this world <em>forever?</em></> : <>Set this world <em>aside?</em></>}
        </h2>
        <p id={descriptionId}>
          {deleteMode ? (
            <>Permanently delete <strong>{worldTitle}</strong>? This removes the world from your collection and it cannot be restored. Associated Storage images may need separate cleanup.</>
          ) : (
            <>Move <strong>{worldTitle}</strong> to your archive? It will disappear from Your Worlds, but you can restore it whenever you like.</>
          )}
        </p>
        <div className="provenance-confirm-actions">
          <button ref={cancelRef} className="provenance-confirm-cancel" type="button" onClick={onCancel} disabled={busy}>
            {deleteMode ? 'Keep this world' : 'Keep world'}
          </button>
          <button className={`provenance-confirm-approve${deleteMode ? ' provenance-confirm-delete' : ''}`} type="button" onClick={onConfirm} disabled={busy}>
            {deleteMode ? (busy ? 'Deleting…' : 'Delete permanently') : 'Move to archive'}
            {!deleteMode && <ArrowRight size={16} />}
          </button>
        </div>
        <small>{deleteMode ? 'This action cannot be undone.' : 'No artwork or world record will be permanently deleted.'}</small>
      </section>
    </div>
  );
}
