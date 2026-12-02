export function Spinner() {
  return (
    <div className="grid place-items-center py-16" role="status" aria-label="Loading">
      <span className="size-6 animate-spin rounded-full border-2 border-brand border-t-transparent" />
    </div>
  );
}
