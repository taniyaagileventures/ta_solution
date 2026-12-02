export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="relative flex items-center gap-2.5">
      <span
        className={`grid size-9 place-items-center rounded-lg text-sm font-bold ${
          inverted ? "bg-white/20 text-white" : "bg-[image:var(--hero)] text-white shadow-md"
        }`}
      >
        TA
      </span>
      <span className="text-lg font-semibold tracking-tight">TA Solution</span>
    </div>
  );
}
