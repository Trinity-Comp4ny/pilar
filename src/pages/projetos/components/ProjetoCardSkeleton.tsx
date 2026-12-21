import { Skeleton } from "@/components/ui/skeleton";

export function ProjetoCardSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-card p-3">
      <div className="flex min-h-5 items-center gap-1.5">
        <Skeleton className="h-2 w-2 rounded-full" />
        <Skeleton className="h-3 w-16 rounded" />
      </div>
      <div className="space-y-1.5">
        <Skeleton className="h-3.5 w-full rounded" />
        <Skeleton className="h-3 w-2/3 rounded" />
      </div>
      <Skeleton className="h-1 w-full rounded" />
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-16 rounded" />
        <Skeleton className="h-3 w-10 rounded" />
      </div>
    </div>
  );
}

export function ProjetoColumnSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: count }).map((_, i) => (
        <ProjetoCardSkeleton key={i} />
      ))}
    </div>
  );
}
