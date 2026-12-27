import { resolveLink } from "@/app/gerador-qr-code-google/short-link";
import { adminDb } from "@/lib/firebase-admin";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (slug.length > 30 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    return new Response(null, { status: 404 });

  try {
    const url = await resolveLink(adminDb(), slug);
    if (!url) return new Response(null, { status: 404 });
    return new Response(null, {
      status: 302,
      headers: {
        Location: url,
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "public, max-age=300, s-maxage=3600",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
