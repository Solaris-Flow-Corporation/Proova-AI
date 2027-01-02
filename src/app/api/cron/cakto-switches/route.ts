import { after } from 'next/server';
import { retryGoogle } from '@/lib/google-purchase';
import { enabled, retrySwitches } from '@/lib/billing/switches';
import { adminDb } from '@/lib/firebase-admin';
import { safeEqual } from '@/lib/safe-equal';

export const maxDuration = 30;

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!safeEqual(token, process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  if (process.env.GOOGLE_ADS_MODE) after(async () => {
    await retryGoogle(adminDb()).catch(() => console.error('[google-ads] Falha ao processar fila'));
  });
  if (!enabled()) return Response.json({ ok: true, disabled: true });
  const results = await retrySwitches(adminDb());
  return Response.json({
    ok: true,
    processed: results.length,
    review: results.filter((s) => s === 'review').length,
  });
}
