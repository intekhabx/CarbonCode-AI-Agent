
import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";

interface RenamePopupProps {
  isOpen: boolean;
  initialValue: string;
  title?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  isLoading?: boolean;
  onRename: (value: string) => void;
  onCancel: () => void;
}

const RenamePopup = ({
  isOpen,
  initialValue,
  title = "Rename chat title",
  placeholder = "Enter new name",
  confirmText = "Update",
  cancelText = "Cancel",
  isLoading = false,
  onRename,
  onCancel,
}: RenamePopupProps) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (isOpen) setValue(initialValue);
  }, [isOpen, initialValue]);

  const trimmedValue = value.trim();
  const isUnchanged = trimmedValue === initialValue.trim();
  const isDisabled = isLoading || !trimmedValue || isUnchanged;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isDisabled) return;

    onRename(trimmedValue);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isLoading) onCancel();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isLoading) onCancel();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-popup-title"
        className="w-full max-w-[400px] overflow-hidden rounded-4xl border border-line bg-surface p-6 shadow-glass"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-glass text-peach">
            <Pencil size={16} strokeWidth={1.8} />
          </div>

          <h2 id="rename-popup-title" className="text-base font-semibold tracking-tight text-label">
            {title}
          </h2>
        </div>

        <input
          autoFocus
          type="text"
          value={value}
          placeholder={placeholder}
          disabled={isLoading}
          maxLength={100}
          onChange={(event) => setValue(event.target.value)}
          className="mt-6 w-full rounded-xl border border-line bg-background/25 px-4 py-3 text-sm text-label outline-none transition-all placeholder:text-muted/60 hover:border-peach/25 focus:border-peach/60 focus:ring-2 focus:ring-peach/10 disabled:cursor-not-allowed disabled:opacity-50"
        />

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="cursor-pointer rounded-xl border border-line bg-glass px-4 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-white/5 hover:text-label disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelText}
          </button>

          <button
            type="submit"
            disabled={isDisabled}
            className="cursor-pointer rounded-xl bg-peach px-5 py-2.5 text-sm font-semibold text-background shadow-[0_2px_12px_rgba(255,177,115,0.12)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {isLoading ? "Updating..." : confirmText}
          </button>
        </div>
      </form>
    </div>
  );
};

export default RenamePopup;
