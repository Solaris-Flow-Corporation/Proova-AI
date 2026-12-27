"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { QRCodeCanvas } from "qrcode.react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  MapPin,
  MessageSquare,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Reveal } from "@/components/landing-fx";
import { reviewLinkFor } from "@/lib/google-place";
import { searchQrPlaces } from "./search";
import { trackEvent } from "@/lib/track";
import { googleLink } from "./google-link";
import { Plans } from "./plans";
import styles from "./qr.module.css";

type Place = {
  name: string;
  address: string;
  place_id: string;
  isMock: boolean;
  signature?: string;
};
const action =
  "inline-flex justify-center items-center gap-2 rounded-xl bg-primary text-primary-foreground px-5 min-h-12 font-bold hover:brightness-105 disabled:opacity-60";
const features = [
  [
    Star,
    "Avaliações do Google",
    "Nos planos completos, acompanhe novas avaliações em um só painel.",
  ],
  [
    Sparkles,
    "Respostas com IA",
    "Revise sugestões personalizadas antes de responder no Google.",
  ],
  [
    MessageSquare,
    "Feedback direto",
    "Use o link de coleta do Proova para ouvir seus clientes e receber alertas no Inbox.",
  ],
  [
    QrCode,
    "Depoimentos públicos",
    "Escolha relatos para compartilhar na página da sua empresa.",
  ],
] as const;

function isMobile() {
  return window.matchMedia("(width < 768px)").matches;
}

function centerMobile(element: HTMLElement | null) {
  if (!isMobile()) return;
  element?.scrollIntoView({
    block: "center",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

export default function Generator() {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [result, setResult] = useState<{
    name: string;
    url: string;
    address?: string;
    signature?: string;
  }>();
  const [pending, setPending] = useState<typeof result>();
  const [shareLink, setShareLink] = useState("");
  const linkTarget = pending ?? result;
  const scanner = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [show, setShow] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    trackEvent("qr_view");
  }, []);
  // Encurta em paralelo com o scanner. O QR impresso sempre abre o Google diretamente.
  useEffect(() => {
    if (!linkTarget) return;
    const { url, name, signature } = linkTarget;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    let active = true;
    async function shorten() {
      try {
        const response = await fetch("/api/qr-links", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url,
            name: signature ? name : undefined,
            signature,
          }),
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (active) {
          setShareLink(data?.path ? window.location.origin + data.path : url);
        }
      } catch {
        if (active) setShareLink(url);
      } finally {
        window.clearTimeout(timer);
      }
    }
    void shorten();
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [linkTarget]);
  useEffect(() => {
    if (!result) return;
    panel.current?.focus({ preventScroll: isMobile() });
    centerMobile(panel.current);
    trackEvent("qr_generate", result.address ? "busca" : "link");
  }, [result]);
  useEffect(() => {
    if (busy || pending) {
      input.current?.blur();
      centerMobile(scanner.current);
    } else if (places.length) centerMobile(choices.current);
    else if (message && !result) centerMobile(feedback.current);
  }, [busy, pending, places, message, result]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      setResult(pending);
      setPending(undefined);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  function generate(
    url: string,
    name: string,
    address?: string,
    signature?: string,
  ) {
    const target = { url, name, address, signature };
    setShareLink("");
    if (isMobile()) setPending(target);
    else setResult(target);
    setPlaces([]);
    setMessage("");
    setShow(false);
  }
  function restart() {
    // Remonta o campo ainda durante o toque para permitir o teclado no iOS.
    flushSync(() => {
      setResult(undefined);
      setQuery("");
      setMessage("");
      setShow(false);
    });
    input.current?.focus({ preventScroll: isMobile() });
    centerMobile(input.current);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || pending) return;
    const text = query.trim();
    setMessage("");
    setPlaces([]);
    const link = googleLink(text);
    if (link) return generate(link, "Seu link do Google");
    if (/:\/\/|^www\.|\S+\.\w+\//i.test(text))
      return setMessage(
        "Use um link do Google Maps ou de avaliação do Perfil da Empresa.",
      );
    if (text.length < 3 || text.length > 120)
      return setMessage(
        "Informe o nome e a cidade da empresa ou cole um link do Google válido.",
      );
    setBusy(true);
    trackEvent("qr_search");
    try {
      const matches: Place[] = await searchQrPlaces(text);
      const valid = matches.filter(
        (p) => !p.isMock && /^[\w-]{10,200}$/.test(p.place_id),
      );
      setPlaces(valid);
      if (!valid.length)
        setMessage(
          "Sem resultados disponíveis. Confira o nome e a cidade ou cole o link de avaliação do Google.",
        );
    } catch {
      setMessage(
        "Busca indisponível. Aguarde um minuto ou cole seu link do Google.",
      );
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!canvas.current) return;
    const a = document.createElement("a");
    a.href = canvas.current.toDataURL("image/png");
    a.download = "avaliacao-google.png";
    a.click();
    setShow(true);
    trackEvent("qr_download");
  }
  async function copy() {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setMessage("Link copiado.");
      trackEvent("qr_copy");
    } catch {
      setMessage("Use a opção de copiar endereço do link acima.");
    }
  }
  return (
    <div className="proova-landing min-h-screen bg-background font-body text-foreground">
      <header className="border-b">
        <div className="mx-auto max-w-6xl flex items-center justify-between h-20 px-5">
          <Link href="/" aria-label="Proova AI · Início">
            {["white", "dark"].map((t) => (
              <Image
                key={t}
                src={"/logo-proovaai-" + t + "mode.png"}
                alt="Proova AI"
                width={116}
                height={48}
                className={t === "white" ? "dark:hidden" : "hidden dark:block"}
              />
            ))}
          </Link>
          <div className="flex items-center gap-4">
            <a
              href="#planos"
              onClick={() => trackEvent("qr_plans")}
              className="text-sm font-semibold"
            >
              Ver planos
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main>
        <section className={styles.hero}>
          <div className="mx-auto max-w-6xl px-5 py-12 lg:py-20 grid gap-10 lg:grid-cols-[1.25fr_1fr] items-center">
            <div className="min-w-0 lp-intro">
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/25 text-accent-foreground px-3 py-2 text-xs font-bold">
                <QrCode size={16} /> Ferramenta gratuita
              </span>
              <h1 className="mt-5 font-headline text-4xl sm:text-5xl lg:text-[3.45rem] font-extrabold leading-[1.09] tracking-tight">
                Crie seu <em className="text-primary">QR Code</em> para
                avaliações no Google
              </h1>
              <p className="mt-5 text-muted-foreground max-w-lg">
                Coloque o código no balcão, na mesa ou na embalagem. Seus
                clientes apontam a câmera e acessam o Google.
              </p>
              {!result ? (
                <>
                  <form
                    onSubmit={submit}
                    className={`${styles.search} mt-7 space-y-3`}
                  >
                    <label htmlFor="empresa" className="font-semibold text-sm">
                      Nome e cidade da empresa ou link do Google Maps
                    </label>
                    <div className="flex items-center gap-3 px-4 rounded-xl border bg-card focus-within:ring-2 ring-primary">
                      <Search
                        size={19}
                        className="shrink-0 text-muted-foreground"
                      />
                      <input
                        ref={input}
                        id="empresa"
                        className="w-full min-w-0 h-14 bg-transparent outline-none"
                        value={query}
                        disabled={busy || !!pending}
                        maxLength={1000}
                        placeholder="Ex. Café Central, Recife"
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setMessage("");
                          setPlaces([]);
                        }}
                      />
                    </div>
                    <button
                      className={action + " w-full lp-action"}
                      disabled={busy || !!pending}
                    >
                      {pending
                        ? "Gerando…"
                        : busy
                          ? "Buscando…"
                          : googleLink(query)
                            ? "Gerar QR Code gratuito"
                            : "Buscar empresa"}
                      <ArrowRight size={18} />
                    </button>
                  </form>
                  <p ref={feedback} role="status" className="mt-3 text-sm">
                    {message}
                  </p>
                  {places.length > 0 && (
                    <div
                      ref={choices}
                      className={`${styles.appear} my-4 rounded-2xl border bg-card p-4`}
                    >
                      <p className="text-sm font-bold">
                        Selecione a empresa para gerar o QR Code
                      </p>
                      <div className="max-h-72 overflow-auto divide-y">
                        {places.map((p) => (
                          <button
                            key={p.place_id}
                            onClick={() =>
                              generate(
                                reviewLinkFor(p.place_id),
                                p.name,
                                p.address,
                                p.signature,
                              )
                            }
                            className="w-full text-left py-3 hover:bg-muted flex items-center gap-3"
                          >
                            <MapPin
                              className="shrink-0 text-primary"
                              size={18}
                            />
                            <span>
                              {p.name}
                              <small className="block text-muted-foreground">
                                {p.address}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="text-xs mt-2 text-muted-foreground">
                        Google Maps
                      </p>
                    </div>
                  )}
                  <details className="text-sm text-muted-foreground">
                    <summary className="cursor-pointer">
                      Não encontrou a empresa? Use o link do Google
                    </summary>
                    <p className="pt-2">
                      No Perfil da Empresa, escolha “Pedir avaliações” e copie o
                      link. Cole no campo acima para abrir diretamente o
                      formulário. Um link de compartilhamento do Maps pode abrir
                      apenas o perfil.
                    </p>
                  </details>
                </>
              ) : (
                <button
                  className="hidden md:inline-block mt-6 font-semibold underline"
                  onClick={restart}
                >
                  Gerar outro código
                </button>
              )}
              <div className="flex flex-wrap gap-4 mt-6 text-xs font-semibold">
                {["Sem cadastro", "Sem cartão", "Sem mensalidade"].map((t) => (
                  <span key={t} className="flex gap-1 items-center">
                    <Check className="text-primary" size={16} />
                    {t}
                  </span>
                ))}
              </div>
            </div>
            {result ? (
              <div
                ref={panel}
                tabIndex={-1}
                className={`${styles.result} scroll-mt-6 min-w-0 rounded-3xl border p-6 bg-card shadow-xl text-center outline-none`}
              >
                <h2 className="text-xl font-bold break-words">{result.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {result.address}
                </p>
                <QRCodeCanvas
                  ref={canvas}
                  size={1024}
                  value={result.url}
                  level="M"
                  marginSize={4}
                  style={{ width: "100%", height: "auto", maxWidth: 244 }}
                  className="mx-auto my-4 rounded-xl"
                />
                <a
                  href={result.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-sm"
                >
                  Confira o destino antes de imprimir ↗
                </a>
                <div
                  className="my-3 rounded-xl bg-muted px-3 py-2 text-sm"
                  aria-live="polite"
                >
                  {shareLink ? (
                    <a
                      href={shareLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block break-all font-semibold hover:underline"
                    >
                      {shareLink === result.url
                        ? "Link original do Google ↗"
                        : shareLink.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  ) : (
                    <span>Preparando link curto…</span>
                  )}
                </div>
                <button onClick={download} className={action + " w-full"}>
                  <Download size={18} />
                  Baixar QR Code em PNG
                </button>
                <div className="mt-2 flex flex-wrap justify-center gap-x-5 md:mt-4">
                  <button
                    className="flex items-center gap-2 max-md:min-h-11 text-sm font-semibold disabled:opacity-50"
                    disabled={!shareLink}
                    onClick={copy}
                  >
                    <Copy size={16} />
                    Copiar link
                  </button>
                  <button
                    type="button"
                    className="inline-flex md:hidden items-center gap-2 min-h-11 text-sm font-semibold"
                    onClick={restart}
                  >
                    <RotateCcw size={16} className="text-primary" aria-hidden />
                    Gerar outro código
                  </button>
                </div>
                <p role="status">{message}</p>
                {show && (
                  <aside
                    className={`${styles.appear} mt-4 p-4 text-left bg-muted rounded-xl text-sm`}
                  >
                    <button
                      aria-label="Fechar sugestão"
                      className="float-right p-1"
                      onClick={() => setShow(false)}
                    >
                      <X size={16} />
                    </button>
                    Seu código está pronto! Quer acompanhar as avaliações e
                    preparar respostas com IA?
                    <a
                      href="#recursos"
                      className="block mt-2 underline font-bold"
                      onClick={() => trackEvent("qr_plans", "apos-download")}
                    >
                      Conhecer o Proova AI
                    </a>
                  </aside>
                )}
              </div>
            ) : (
              <div
                ref={scanner}
                className={pending ? styles.generating : undefined}
              >
                <div aria-hidden className={styles.stage}>
                  <div className={styles.phone}>
                    <div className={styles.screen}>
                      <QrCode size={140} strokeWidth={1.35} />
                    </div>
                    <div className="flex gap-1 text-primary">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} fill="currentColor" size={21} />
                      ))}
                    </div>
                    <strong>Avalie sua experiência</strong>
                  </div>
                </div>
                <div role="status" className="text-center font-bold md:hidden">
                  {pending
                    ? "Gerando seu QR Code…"
                    : busy
                      ? "Buscando empresa…"
                      : ""}
                </div>
                {pending && <div className={styles.progress} aria-hidden />}
              </div>
            )}
          </div>
        </section>
        <section id="recursos" className="border-t py-16 px-5">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-center font-headline font-bold text-3xl sm:text-4xl">
              Receber avaliações é{" "}
              <em className="text-primary">só o começo.</em>
            </h2>
            <p className="text-center mt-4 text-muted-foreground">
              O QR gratuito abre o Google diretamente. Com uma assinatura, você
              também pode coletar relatos pelo Proova AI.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 my-9">
              {features.map(([Icon, title, desc]) => (
                <Reveal
                  as="article"
                  key={title}
                  className={`${styles.feature} p-6 rounded-3xl border bg-card`}
                >
                  <Icon className="text-primary mb-4" />
                  <h3 className="font-bold">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
                </Reveal>
              ))}
            </div>
            <table className="text-sm w-full max-w-2xl mx-auto text-center">
              <caption className="font-headline text-2xl font-bold mb-5">
                O que está incluído?
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="text-left">
                    Recurso
                  </th>
                  <th scope="col">Grátis</th>
                  <th scope="col">Starter</th>
                  <th scope="col">Completo</th>
                </tr>
              </thead>
              <tbody>
                {[
                  "QR Code e link",
                  "Inbox e página pública",
                  "Sugestões com IA",
                  "Busca automática no Google",
                ].map((label, i) => (
                  <tr key={label} className="border-t">
                    <th className="text-left py-3 font-normal">{label}</th>
                    <td>{i === 0 ? "Sim" : "—"}</td>
                    <td>{i < 3 ? "Sim" : "—"}</td>
                    <td>Sim</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <Plans />
      </main>
      <footer className="flex gap-6 py-8 justify-center text-sm">
        <Link href="/">Proova AI</Link>
        <Link href="/privacy">Privacidade</Link>
        <Link href="/terms">Termos</Link>
      </footer>
    </div>
  );
}
