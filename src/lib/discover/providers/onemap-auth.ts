const AUTH_URL = "https://www.onemap.gov.sg/api/auth/post/getToken";

const REQUEST_TIMEOUT_MS = 15_000;

interface OneMapTokenResponse {
  access_token: string;
  expiry_timestamp: number | string;
}

let cachedToken: string | null = null;
let tokenExpiry = 0;
let pendingAuthentication: Promise<string> | null = null;

function getCredentials() {
  const email = process.env.ONEMAP_EMAIL?.trim();
  const password = process.env.ONEMAP_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Missing ONEMAP_EMAIL or ONEMAP_PASSWORD. Check your .env.local file.",
    );
  }

  return { email, password };
}

async function authenticate(): Promise<string> {
  const credentials = getCredentials();

  let response: Response;

  try {
    response = await fetch(AUTH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(credentials),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error("Unable to reach the OneMap authentication service.");
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      `OneMap authentication returned an unexpected response (HTTP ${response.status}).`,
    );
  }

  if (!response.ok) {
    const errorData = data as {
      error?: string;
      message?: string;
    };

    throw new Error(
      `OneMap authentication failed (HTTP ${response.status}): ${
        errorData.error ?? errorData.message ?? response.statusText
      }`,
    );
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !("access_token" in data) ||
    !("expiry_timestamp" in data)
  ) {
    throw new Error("OneMap authentication response is missing token details.");
  }

  const tokenData = data as OneMapTokenResponse;
  const rawExpiry = Number(tokenData.expiry_timestamp);
  const expiry =
    rawExpiry > 1_000_000_000_000
      ? rawExpiry / 1000
      : rawExpiry;

  if (
    typeof tokenData.access_token !== "string" ||
    !tokenData.access_token ||
    !Number.isFinite(expiry)
  ) {
    throw new Error("OneMap returned invalid authentication details.");
  }

  cachedToken = tokenData.access_token;
  tokenExpiry = expiry;

  return cachedToken;
}

/**
 * Returns a valid cached token or obtains a new one.
 *
 * Tokens are reused until they have less than 60 seconds remaining.
 */
export async function getOneMapToken(forceRefresh = false): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  if (!forceRefresh && cachedToken && tokenExpiry > now + 60) {
    return cachedToken;
  }

  // Prevent simultaneous requests from authenticating repeatedly.
  if (pendingAuthentication) {
    return pendingAuthentication;
  }

  pendingAuthentication = authenticate();

  try {
    return await pendingAuthentication;
  } finally {
    pendingAuthentication = null;
  }
}

/**
 * Sends an authenticated GET request to OneMap.
 * Refreshes the token once if OneMap responds with HTTP 401.
 */
export async function oneMapGet(url: string): Promise<Response> {
  let token = await getOneMapToken();

  const makeRequest = (accessToken: string) =>
    fetch(url, {
      method: "GET",
      headers: {
        Authorization: accessToken,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

  let response = await makeRequest(token);

  if (response.status === 401) {
    token = await getOneMapToken(true);
    response = await makeRequest(token);
  }

  return response;
}
