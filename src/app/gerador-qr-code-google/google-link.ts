// Only direct Maps and review destinations. Never use a generic Google redirect.
export function googleLink(raw: string) {
  const value = raw.trim();
  if (!value || value.length > 1000 || /[\\\r\n]/.test(value)) return null;
  try {
    const url = new URL(
      /^https:\/\//i.test(value) ? value : "https://" + value,
    );
    if (url.username || url.password || url.port || url.protocol !== "https:")
      return null;
    const { hostname: host, pathname: path, searchParams: params } = url;
    // Os links dinâmicos do Maps também aceitam redirecionamentos por plataforma.
    for (const key of params.keys()) {
      if (
        /^(url|continue|redirect|redirect_uri|next|link|afl|ifl|ipfl|ofl|fallback|browser_fallback_url)$/i.test(
          key,
        )
      )
        return null;
    }
    if (host === "g.page" && /^\/r\/[\w-]+(?:\/review)?\/?$/.test(path))
      return url.href;
    if (host === "maps.app.goo.gl" && /^\/[\w-]+\/?$/.test(path))
      return url.href;
    if (host === "goo.gl" && /^\/maps\/[\w-]+\/?$/.test(path)) return url.href;
    if (
      host === "search.google.com" &&
      path === "/local/writereview" &&
      /^[\w-]+$/.test(params.get("placeid") || "")
    )
      return url.href;
    if (/^(?:(?:www|maps)\.)?google\.com(?:\.br)?$/.test(host)) {
      if (/^\/maps\/(place|search)\/.+/.test(path)) return url.href;
      if (
        (/^\/maps\/?$/.test(path) ||
          (host.startsWith("maps.") && path === "/")) &&
        ["cid", "q", "query", "query_place_id"].some((k) =>
          params.get(k)?.trim(),
        )
      )
        return url.href;
    }
  } catch {
    return null;
  }
  return null;
}
