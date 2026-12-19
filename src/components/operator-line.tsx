import Link from 'next/link';

/**
 * Linha de identificação do operador, no rodapé das páginas públicas.
 * `withLinks`: mostra também Termos de Uso e Política de Privacidade ao lado (para rodapés que ainda não os têm).
 */
export function OperatorLine({ withLinks = false }: { withLinks?: boolean }) {
  return (
    <p className="px-4 text-[10px] leading-relaxed text-muted-foreground/70 font-medium text-center">
      Proova AI é operado por Wyctor Silva. Contato:{' '}
      <a href="mailto:contato@useproovaai.com.br" className="hover:text-primary hover:underline">contato@useproovaai.com.br</a> · Teixeira/PB
      {withLinks && (
        <>
          {' '}·{' '}
          <Link href="/terms" className="hover:text-primary hover:underline">Termos de Uso</Link>
          {' '}·{' '}
          <Link href="/privacy" className="hover:text-primary hover:underline">Política de Privacidade</Link>
        </>
      )}
    </p>
  );
}
