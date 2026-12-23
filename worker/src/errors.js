/** Shared error types mapped to HTTP responses (port of services/errors.py). */

export class SearchError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = 'SearchError';
    this.status = status;
  }
}

export class ImageValidationError extends SearchError {
  constructor(message) {
    super(message, 422);
    this.name = 'ImageValidationError';
  }
}

export class ProviderError extends SearchError {
  constructor(message, status = 502) {
    super(message, status);
    this.name = 'ProviderError';
  }
}

export class ConfigurationError extends SearchError {
  constructor(message) {
    super(message, 400);
    this.name = 'ConfigurationError';
  }
}

/** Translate a provider HTTP status code into a user friendly message. */
export function mapProviderHttpError(status, providerName, detail = '') {
  if (status === 401 || status === 403) {
    return new ProviderError(
      `${providerName} rejected the API key. Check your credentials in the .env file.`,
      401
    );
  }
  if (status === 402) {
    return new ProviderError(
      `${providerName} reported insufficient credits or an expired plan.`,
      402
    );
  }
  if (status === 429) {
    return new ProviderError(
      `${providerName} rate limit reached. Wait a moment and try again.`,
      429
    );
  }
  if (status >= 500) {
    return new ProviderError(`${providerName} is currently unavailable (HTTP ${status}).`, 502);
  }

  let message = `${providerName} request failed (HTTP ${status}).`;
  if (detail) message = `${message} ${detail}`;
  return new ProviderError(message, 502);
}

/** Map a fetch() failure onto the same wording as the local backend. */
export function mapProviderTransportError(error, providerName) {
  const timedOut =
    error &&
    (error.name === 'TimeoutError' ||
      error.name === 'AbortError' ||
      /timeout/i.test(error.message || ''));
  if (timedOut) {
    return new ProviderError(
      `The visual search request to ${providerName} timed out. Please retry.`,
      504
    );
  }
  if (error instanceof TypeError) {
    return new ProviderError(
      `Could not reach ${providerName}. Check your network connection and retry.`,
      502
    );
  }
  return new ProviderError(`${providerName} request failed. Please retry.`, 502);
}
