import { Skeleton } from '@/components/ui/skeleton';

/** Esqueleto do Inbox privado (cabeçalho, números, filtros e cartões): aparece no lugar da tela de carregamento. */
export function InboxSkeleton() {
  return (
    <div className="min-h-screen bg-muted/20 flex flex-col" role="status" aria-label="Carregando o Inbox">
      <div className="fixed top-0 w-full h-16 border-b bg-background flex items-center gap-3 px-3 z-[120]">
        <Skeleton className="h-10 w-10 rounded-xl" />
        <Skeleton className="h-7 w-28" />
        <Skeleton className="ml-auto h-9 w-9 rounded-full" />
      </div>
      <main className="flex-1 p-4 max-w-3xl mx-auto w-full pt-20 space-y-4">
        <div className="space-y-2"><Skeleton className="h-6 w-40" /><Skeleton className="h-3 w-64 max-w-full" /></div>
        <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
        <div className="flex gap-2 overflow-hidden"><Skeleton className="h-9 w-24 rounded-full" /><Skeleton className="h-9 w-28 rounded-full" /><Skeleton className="h-9 w-20 rounded-full" /></div>
        <Skeleton className="h-11 w-full rounded-xl" />
        {[0, 1].map((i) => (
          <div key={i} className="rounded-[1.75rem] bg-background p-4 space-y-3">
            <div className="flex items-center gap-3"><Skeleton className="h-9 w-9 rounded-2xl" /><div className="space-y-1.5 flex-1"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-2.5 w-24" /></div><Skeleton className="h-3 w-20" /></div>
            <Skeleton className="h-16 w-full rounded-2xl" />
            <div className="grid grid-cols-2 gap-2"><Skeleton className="h-10 rounded-xl" /><Skeleton className="h-10 rounded-xl" /></div>
          </div>
        ))}
      </main>
    </div>
  );
}
