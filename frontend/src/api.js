const API_BASE = import.meta.env.VITE_API_BASE || '/api';
const REQUEST_TIMEOUT_MS = 95000;

async function parseJson(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message =
      body && body.error
        ? body.error
        : `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    error.body = body;
    throw error;
  }

  if (body && body.success === false) {
    throw new Error(body.error || 'The search failed.');
  }

  return body;
}

export async function checkHealth() {
  const response = await fetch(`${API_BASE}/health`);
  return parseJson(response);
}

export async function searchByImage(file, { mode, country, language } = {}) {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('mode', mode || 'prioritize_india');
  if (country) formData.append('country', country);
  if (language) formData.append('language', language);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}/search/image`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    return await parseJson(response);
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The search took too long and was cancelled. Please retry.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchByUrl(url, { mode, country, language } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}/search/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        mode: mode || 'prioritize_india',
        country: country || null,
        language: language || null,
      }),
      signal: controller.signal,
    });
    return await parseJson(response);
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The search took too long and was cancelled. Please retry.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Run YOLO26 outfit detection; returns annotated image + per-class crops. */
export async function detectByImage(file) {
  const formData = new FormData();
  formData.append('image', file);

  const controller = new AbortController();
  // First request loads torch + the model (a few seconds), later ones are fast.
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}/detect/image`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    return await parseJson(response);
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Detection took too long and was cancelled. Please retry.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Convert a data-URL crop back into a File so it can reuse the search API. */
export async function dataUrlToFile(dataUrl, fileName) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
}
