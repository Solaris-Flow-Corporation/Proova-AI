'use client';
import { useContext } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GoogleButton } from '@/components/google-button';
import { cn } from '@/lib/utils';
import { Reveal, TiltCard } from '@/components/landing-fx';
import { Campaign, FounderBanner, OfferPrice, rememberPlan, useCampaign } from '@/components/founders';
import { planPrices, selection } from '@/lib/plan-prices';

export function Plans(){
  const {state, retry} = useCampaign();
  return <Campaign.Provider value={state}><PricingSection retry={retry} /></Campaign.Provider>;
}
function PricingSection({ retry }: { retry: () => void }) {
  const campaign = useContext(Campaign);
  const prices = planPrices(campaign);
  const promo = !!prices?.promo;
  const plans = [
    {
      id: 'starter',
      name: "Starter",
      offer: prices?.starter,
      period: "/mês",
      description: "Para uma empresa que quer começar a coletar avaliações.",
      highlight: false,
      benefits: [
        "Respostas por IA (até 10 por mês)",
        "Inbox privado com alertas por e-mail",
        "Sugestões de mensagem para WhatsApp",
        "Link de coleta e QR Code de balcão",
        "Página com até 10 depoimentos, horários e botão de WhatsApp",
      ],
    },
    {
      id: 'monthly',
      name: "Proova AI mensal",
      offer: prices?.monthly,
      period: "/mês",
      description: "Para acompanhar avaliações do Google e gerenciar até 5 empresas.",
      highlight: true,
      benefits: [
        "Até 1.000 respostas por IA por mês",
        "Busca automática das avaliações do Google",
        "Resposta automática a depoimentos no Proova",
        "Métricas e relatório semanal",
        "Inbox privado com alerta por e-mail e push",
        "Coleta de depoimento em vídeo",
        "Página pública completa e sem a marca Proova",
        "Até 5 empresas e suporte prioritário",
      ],
    },
    {
      id: 'yearly',
      name: "Proova AI anual",
      offer: prices?.yearly,
      period: "/ano",
      description: !prices ? "Todos os recursos do plano mensal, com cobrança anual." : promo ? "Equivale a R$ 41,25/mês, com cobrança anual." : "Os recursos do plano completo por cerca de R$ 75,00 ao mês, em cobrança anual.",
      highlight: false,
      benefits: [
        "Tudo do plano mensal",
        "Cobrança recorrente anual",
        ...(prices ? [promo ? "Economia de R$ 98,89 em relação a 12 mensalidades" : "Economia de R$ 179,89 em relação a 12 mensalidades"] : []),
        ...(prices ? [prices.yearly.original ? "Preço fundador enquanto a mesma assinatura permanecer ativa" : "Preço travado por 12 meses"] : []),
      ],
    },
  ];

  return (
    <section id="planos" className="w-full py-20 md:py-24 bg-primary/5 border-b">
      <div className="container px-4 mx-auto max-w-6xl">
        <Reveal as="header" className="text-center space-y-3 mb-12">
          <h2 className="text-3xl md:text-4xl font-extrabold font-headline tracking-tight">Qual plano combina com <span className="text-primary italic pr-2">a sua rotina?</span></h2>
          <p className="text-sm md:text-base text-muted-foreground font-medium">Comece pelo Starter para reunir depoimentos. Se quiser buscar automaticamente novas avaliações do Google, escolha o Proova AI mensal ou anual.</p>
        </Reveal>
        {campaign && !campaign.error && <FounderBanner state={campaign} />}
        {!campaign && <p role="status" className="mb-5 text-center text-sm">Conferindo preços…</p>}
        {campaign?.error && (
          <div role="alert" className="mb-5 text-center text-sm">
            Não foi possível confirmar os preços agora.{' '}
            <button type="button" onClick={retry} className="font-bold underline underline-offset-4">Tentar novamente</button>
          </div>
        )}
        <div className="grid gap-6 lg:grid-cols-3 max-lg:max-w-lg max-w-6xl mx-auto items-stretch">
          {plans.map((plan, idx) => (
            <Reveal key={plan.id} delay={idx * 120} className="h-full"><TiltCard className="h-full rounded-3xl" max={2}><div style={{ transformStyle: "preserve-3d" }} className={cn("relative flex h-full flex-col rounded-3xl border p-6 xl:p-8 bg-background shadow-sm hover:shadow-lg transition-shadow", plan.highlight ? "border-primary ring-1 ring-primary" : "border-b-border")}>
              {plan.highlight && (
                <span style={{ transform: "translateZ(50px)" }} className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary-foreground">Plano completo</span>
              )}
              <h3 style={{ transform: "translateZ(26px)" }} className="text-lg font-bold font-headline">{plan.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground font-medium min-h-[2.5rem]">{plan.description}</p>
              <div style={{ transform: "translateZ(44px)" }} className="mt-3">
                {plan.offer?.original && (
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 [&>span:last-child]:text-xs">
                    <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] font-bold text-accent-foreground">Fundador</span>
                    <OfferPrice offer={plan.offer} />
                  </div>
                )}
                {plan.offer ? (
                  <p className="flex flex-wrap items-baseline gap-1">
                    <span className="text-4xl font-extrabold tracking-tight">{plan.offer.price}</span>
                    <span className="text-sm text-muted-foreground font-medium">{plan.period}</span>
                  </p>
                ) : campaign?.error ? (
                  <p className="py-2 text-sm font-medium">Preço indisponível</p>
                ) : (
                  <div aria-hidden="true" className="h-10 w-44 max-w-full animate-pulse rounded-lg bg-foreground/10" />
                )}
              </div>
              <ul style={{ transform: "translateZ(14px)" }} className="mt-6 space-y-3 flex-1">
                {plan.benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3 text-sm font-medium">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
              {prices ? (
                <div style={{ transform: "translateZ(34px)" }} className="mt-8 block" onClickCapture={() => rememberPlan(selection[plan.id as keyof typeof selection], promo)}>
                  <GoogleButton cta={`plano-${plan.id}`} label={promo ? 'Quero ser fundador' : 'Entrar com Google'} logo={promo} variant={plan.highlight ? "default" : "outline"} className="w-full h-12 rounded-xl text-xs font-bold uppercase tracking-wide gap-2" />
                  <Link className="block text-center text-xs underline mt-3" href="/signup">Criar conta com e-mail</Link>
                </div>
              ) : (
                <Button type="button" variant="outline" className="mt-8 h-12 w-full rounded-xl" disabled={!campaign?.error} onClick={retry}>
                  {campaign?.error ? 'Consultar preços novamente' : 'Conferindo preços…'}
                </Button>
              )}
            </div></TiltCard></Reveal>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground font-medium">Entre pelo Google ou cadastre seu e-mail. Confirme o plano e use o mesmo e-mail no pagamento. Você tem 7 dias para pedir o reembolso integral.</p>
      </div>
    </section>
  );
}
