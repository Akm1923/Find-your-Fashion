/** Runtime configuration from Worker env (vars + secrets). */

function clampInt(raw, fallback, min, max) {
  const value = parseInt(String(raw ?? '').trim(), 10);
  if (Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function getSettings(env) {
  return {
    provider: 'serper',
    serperApiKey: (env.SERPER_API_KEY || '').trim(),
    cloudName: (env.CLOUDINARY_CLOUD_NAME || '').trim(),
    cloudinaryApiKey: (env.CLOUDINARY_API_KEY || '').trim(),
    cloudinaryApiSecret: (env.CLOUDINARY_API_SECRET || '').trim(),
    maxResults: clampInt(env.MAX_RESULTS, 10, 1, 60),
    defaultCountry: (env.DEFAULT_COUNTRY || 'in').trim().toLowerCase() || 'in',
    defaultLanguage: (env.DEFAULT_LANGUAGE || 'en').trim().toLowerCase() || 'en',
    requestTimeout: clampInt(env.REQUEST_TIMEOUT, 60, 5, 300),
    allowedOrigins: String(env.ALLOWED_ORIGINS || '*')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  };
}

export function imageHostingConfigured(settings) {
  return Boolean(
    settings.cloudName && settings.cloudinaryApiKey && settings.cloudinaryApiSecret
  );
}

export function hasSearchCredentials(settings) {
  return Boolean(settings.serperApiKey);
}
