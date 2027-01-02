import { validateGoogle } from '@/lib/google-purchase';
import { safeEqual } from '@/lib/safe-equal';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!safeEqual(token, process.env.CRON_SECRET)) return Response.json({ ok: false }, { status: 401 });
  try {
    const receipt = await validateGoogle();
    return Response.json({ ok: true, validateOnly: true, ...receipt });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    return Response.json(
      {
        ok: false,
        validateOnly: true,
        reason: /^(oauth|config|response|http_\d{3})$/.test(reason) ? reason : 'transport',
      },
      { status: 502 },
    );
  }
}
