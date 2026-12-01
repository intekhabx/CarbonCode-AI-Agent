type MiniLoaderProps = {
  text?: string;
  className?: string;
};


export default function MiniLoader({ text, className = "min-h-[calc(100dvh-4rem)]" }: MiniLoaderProps) {
  return (
    <div role="status" className={`relative flex w-full flex-col items-center justify-center gap-3 overflow-hidden ${className}`}>

      {/* Logo inside a spinning ring */}
      <div className="relative flex h-7 w-7 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-line" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-r-crimson border-t-coral" />
        <img src="/favicon.svg" alt="" className="h-5 w-5 animate-pulse opacity-30" />
      </div>

      <p className={text ? "relative font-mono text-xs text-cream/60" : "sr-only"}>{text ?? "Loading"}</p>

    </div>
  );
}
