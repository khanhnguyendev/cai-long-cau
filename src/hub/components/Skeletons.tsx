import { Skeleton } from '@/platform/ui/ui';

/** Placeholders shaped like each hub page, shown while its data loads. */

export function NavSkeleton() {
  return <Skeleton className="h-11 w-28 rounded-full" />;
}

function Status({ label }: { label: string }) {
  return (
    <span role="status" className="sr-only">
      {label}
    </span>
  );
}

/** Calendar leaf + title, like the top of an event page. */
function LeafHeader({ lines = 2 }: { lines?: number }) {
  return (
    <div className="flex items-start gap-4">
      <Skeleton className="size-[4.5rem] shrink-0 rounded-2xl" />
      <div className="flex flex-1 flex-col gap-2.5 pt-1">
        <Skeleton className="h-9 w-4/5" />
        {lines > 1 && <Skeleton className="h-9 w-1/2" />}
        <Skeleton className="mt-1 h-4 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function EventSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Status label="Đang tải sự kiện" />
      <LeafHeader />
      <Skeleton className="h-[4.5rem] rounded-2xl" />
      <Skeleton className="aspect-[16/10] w-full rounded-[20px]" />
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-full rounded-full" />
        <Skeleton className="h-4 w-11/12 rounded-full" />
        <Skeleton className="h-4 w-3/5 rounded-full" />
      </div>
    </div>
  );
}

export function MeSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <Status label="Đang tải tài khoản" />
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/2 rounded-full" />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-44" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3.5 p-2.5">
            <Skeleton className="h-[3.25rem] w-12 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-3.5 w-1/3 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CheckinSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 pt-4">
      <Status label="Đang tải check-in" />
      <LeafHeader />
      <Skeleton className="h-40 rounded-[24px]" />
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Status label="Đang tải trang quản trị" />
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-11 w-28 rounded-xl" />
      </div>
      <Skeleton className="h-12 rounded-xl" />
      <div className="flex flex-col">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-line py-2.5">
            <Skeleton className="size-16 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-2/5 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
