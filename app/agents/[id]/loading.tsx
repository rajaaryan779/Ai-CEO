export default function Loading() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <p className="text-sm text-muted-foreground">Opening agent…</p>
      <div aria-hidden className="h-12 w-64 animate-pulse rounded-xl bg-muted" />
      <div aria-hidden className="h-40 animate-pulse rounded-xl bg-muted" />
      <div aria-hidden className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
