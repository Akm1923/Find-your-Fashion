/** Serper.dev Google Lens provider (port of providers/serper.py). */

import {
  ProviderError,
  mapProviderHttpError,
  mapProviderTransportError,
} from './errors.js';

const LENS_ENDPOINT = 'https://google.serper.dev/lens';

/** Run a Google Lens search using a public image URL. */
export async function search(imageUrl, country, language, settings) {
  const headers = {
    'X-API-KEY': settings.serperApiKey,
    'Content-Type': 'application/json',
  };
  const payload = {
    url: imageUrl,
    gl: country,
    hl: language,
  };

  let response;
  try {
    response = await fetch(LENS_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(settings.requestTimeout * 1000),
    });
  } catch (error) {
    throw mapProviderTransportError(error, 'Serper.dev');
  }

  if (response.status >= 400) {
    let detail = '';
    try {
      const body = await response.json();
      detail = String(body.error || body.message || '');
    } catch {
      detail = (await response.text().catch(() => '')).slice(0, 200);
    }
    throw mapProviderHttpError(response.status, 'Serper.dev', detail);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ProviderError('Serper.dev returned an unreadable response.', 502);
  }

  if (data && data.error) {
    throw new ProviderError(`Serper.dev error: ${data.error}`, 502);
  }

  return data;
}
