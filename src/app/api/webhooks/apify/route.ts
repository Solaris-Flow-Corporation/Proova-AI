import { NextResponse } from 'next/server';
import { ingestDataset, safeEqual } from '@/lib/reviews/sync';

export const maxDuration = 60;

/** Recebe o aviso da Apify de que a busca terminou e grava as avaliações. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  if (!safeEqual(url.searchParams.get('secret'), process.env.APIFY_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const businessId = url.searchParams.get('biz');
  let datasetId: string | undefined;
  try {
    const body = await req.json();
    datasetId = body?.resource?.defaultDatasetId;
  } catch {}
  if (!businessId || !datasetId) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  try {
    const result = await ingestDataset(businessId, datasetId);
    console.log('[reviews] webhook', businessId, result);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error('[reviews] webhook falhou:', (e as Error).message);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
