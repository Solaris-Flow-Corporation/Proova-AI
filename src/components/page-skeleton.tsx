import { Skeleton } from '@/components/ui/skeleton';

/** Esqueleto do painel enquanto os dados carregam (substitui a tela de carregamento com logo). */
export function PageSkeleton() {
  return (
    <div className="min-h-screen bg-muted/20 flex flex-col" role="status" aria-label="Carregando">
      <div className="fixed top-0 w-full h-16 md:h-20 border-b bg-surface flex items-center gap-3 px-3 z-[120]">
        <Skeleton className="h-10 w-10 rounded-xl" />
        <Skeleton className="h-8 w-36 md:w-52" />
        <Skeleton className="ml-auto h-9 w-9 rounded-full" />
      </div>
      <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full pt-24 md:pt-32 pb-12 space-y-6">
        <div className="space-y-2"><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-72 max-w-full" /></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-[1.5rem]" />)}
        </div>
        <Skeleton className="h-56 rounded-[2rem]" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-[2rem]" />)}
        </div>
      </main>
    </div>
  );
}

/** Mantém as colunas e os cartões da configuração inicial durante a leitura da empresa. */
export function SettingsSkeleton() {
  return (
    <div role="status" aria-label="Carregando" className="min-h-screen motion-reduce:[&_*]:animate-none">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-8">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="size-9 rounded-full" />
      </div>
      <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 pb-14 pt-4 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] lg:gap-14 lg:pt-10">
        <div className="min-w-0 lg:pt-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-3 h-9 w-full max-w-xs lg:h-12" />
          <Skeleton className="mt-3 h-5 w-40 lg:h-12 lg:w-52" />
          <div className="mt-9 hidden space-y-7 lg:block">
            {[1, 2, 3].map(step => (
              <div key={step} className="flex items-center gap-4">
                <Skeleton className="size-10 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-6">
          {[1, 2].map(step => (
            <div key={step} className="space-y-4 rounded-[2rem] bg-surface p-6 shadow-xl md:p-8">
              <Skeleton className="h-6 w-36 max-w-full bg-foreground/10" />
              <Skeleton className="h-3 w-24 bg-foreground/10" />
              <div className="flex gap-3">
                <Skeleton className="h-12 flex-1 rounded-xl bg-foreground/10" />
                <Skeleton className="h-12 w-1/4 rounded-xl bg-foreground/10" />
              </div>
              {step === 2 && <Skeleton className="h-24 rounded-2xl bg-foreground/10" />}
            </div>
          ))}
          <Skeleton className="h-12 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
