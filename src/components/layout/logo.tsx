export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="relative flex items-center gap-2.5">
      <span
        className={`grid size-9 place-items-center rounded-md text-sm font-bold tracking-tight ${
          inverted ? "bg-white text-ink" : "bg-ink text-white"
        }`}
      >
        TA
      </span>
      <span className="text-base font-semibold tracking-tight">TA Solution</span>
    </div>
  );
}
