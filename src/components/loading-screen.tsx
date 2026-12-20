'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { PageSkeleton, SettingsSkeleton } from '@/components/page-skeleton';
import { Skeleton } from '@/components/ui/skeleton';

export function LoadingScreen({ fullScreen = true, className }: { fullScreen?: boolean; className?: string }) {
  const path = usePathname();
  if (fullScreen && path === '/settings') return <SettingsSkeleton />;
  if (fullScreen && path === '/dash') return <PageSkeleton />;

  const pricing = path === '/pricing';
  return (
    <div role="status" aria-label="Carregando" className={cn(
      'mx-auto flex w-full flex-col justify-center gap-6 px-5 py-12 motion-reduce:[&_*]:animate-none',
      fullScreen && 'min-h-screen',
      pricing ? 'max-w-6xl' : 'max-w-lg',
      className
    )}>
      <Skeleton className="mx-auto h-8 w-2/3 max-w-md" />
      <Skeleton className="mx-auto h-4 w-1/2" />
      <div className={cn('grid gap-5', pricing && 'md:grid-cols-3')}>
        {Array.from({ length: pricing ? 3 : 1 }, (_, i) => (
          <div key={i} className="space-y-5 rounded-[2rem] bg-surface p-6 shadow-xl">
            <Skeleton className="h-6 w-1/2 bg-foreground/10" />
            <Skeleton className="h-12 rounded-xl bg-foreground/10" />
            <Skeleton className="h-12 rounded-xl bg-foreground/10" />
            <Skeleton className="h-12 rounded-xl bg-foreground/15" />
          </div>
        ))}
      </div>
    </div>
  );
}
