export type CampaignState = {
  enabled: boolean;
  available: boolean;
  count?: number;
  badge?: string | null;
  error?: boolean;
};

type Session = { isAnonymous: boolean; getIdToken(refresh?: boolean): Promise<string> };

// Repete somente a consulta. Reservas e pagamentos nunca passam por esta função.
export async function readCampaign(
  user: Session | null | undefined,
  catalogOnly: boolean,
  signal: AbortSignal,
  request: typeof fetch = fetch,
  delays = [400, 1000, 2000],
): Promise<CampaignState> {
  let refresh = false;
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw new Error('cancelled');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, 7000);
    let retryable = true;
    try {
      const token: string | null = user && !user.isAnonymous ? await user.getIdToken(refresh) : null;
      refresh = false;
      if (controller.signal.aborted) throw new Error('cancelled');
      const response: Response = await request(catalogOnly ? '/api/founders?catalog=1' : '/api/founders', {
        cache: 'no-store',
        signal: controller.signal,
        headers: token ? {Authorization: 'Bearer ' + token} : {},
      });
      if (!response.ok) {
        refresh = response.status === 401;
        retryable = refresh || response.status === 408 || response.status === 429 || response.status >= 500;
        throw new Error('campaign HTTP ' + response.status);
      }
      const data = await response.json();
      if (typeof data?.enabled !== 'boolean' || typeof data.available !== 'boolean' ||
          (data.available && !data.enabled)) throw new Error('invalid campaign response');
      return data;
    } catch (error) {
      if (signal.aborted || !retryable || attempt >= delays.length) throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    }
    await new Promise(resolve => setTimeout(resolve, delays[attempt]));
  }
}
