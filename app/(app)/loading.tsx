export default function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Načítám">
      <div className="h-8 w-64 rounded-md bg-line" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="aspect-[4/3] rounded-[var(--radius-card)] bg-line/70" />
        ))}
      </div>
    </div>
  );
}
