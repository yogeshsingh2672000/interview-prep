export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-4xl animate-pulse space-y-5" aria-busy="true">
      <div className="h-4 w-40 rounded-lg bg-surface" />
      <div className="h-10 w-3/4 rounded-xl bg-surface" />
      <div className="h-4 w-2/3 rounded-lg bg-surface" />
      <div className="mt-8 h-64 rounded-3xl bg-surface" />
      <div className="h-40 rounded-3xl bg-surface" />
    </div>
  );
}
