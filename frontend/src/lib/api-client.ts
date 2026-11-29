type ApiRequest = Readonly<{
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body: string | undefined;
  signal: AbortSignal | undefined;
}>;
type ApiErrorContext = Readonly<{
  method: string;
  path: string;
  status: number | null;
  responseBody: string | null;
}>;

export class ApiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiConfigurationError";
  }
}

export class ApiRequestError extends Error {
  readonly context: ApiErrorContext;

  constructor(message: string, context: ApiErrorContext, cause: unknown) {
    super(message, { cause });
    this.name = "ApiRequestError";
    this.context = context;
  }
}

export class ApiResponseError extends Error {
  constructor(path: string, responseBody: unknown) {
    super("The account service returned an unexpected response. Please contact the MATCH team.");
    this.name = "ApiResponseError";
    console.error("Invalid API response", { path, responseBody });
  }
}

function resolveApiUrl(path: string): URL {
  const origin: string | undefined = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!origin) throw new ApiConfigurationError("Account services are not connected yet. Please try again once the service is available.");
  let baseUrl: URL;
  try {
    baseUrl = new URL(origin);
  } catch (error: unknown) {
    if (!(error instanceof TypeError)) throw error;
    throw new ApiConfigurationError("The account service address is invalid. Please contact the MATCH team.");
  }
  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password || baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    throw new ApiConfigurationError("The account service must use an HTTP(S) origin without credentials, a path, query parameters, or a fragment. Please contact the MATCH team.");
  }
  return new URL(path, baseUrl);
}

function retryDelay(attempt: number): Promise<void> {
  return new Promise((resolve: () => void): void => { setTimeout(resolve, attempt * 400); });
}

/** Retries transient failures; the backend must honor Idempotency-Key on POST requests. Request bodies containing credentials are never logged. */
export async function requestApi({ method, path, body, signal }: ApiRequest): Promise<unknown> {
  const url: URL = resolveApiUrl(path);
  const attempts: number = 3;
  const headers: Headers = new Headers({ "Content-Type": "application/json", Accept: "application/json" });
  if (method === "POST") headers.set("Idempotency-Key", crypto.randomUUID());
  for (let attempt: number = 1; attempt <= attempts; attempt += 1) {
    signal?.throwIfAborted();
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        credentials: "include",
        headers,
        body,
        signal,
        cache: "no-store",
      });
    } catch (error: unknown) {
      if (!(error instanceof TypeError)) throw error;
      const requestError: ApiRequestError = new ApiRequestError("We could not reach the account service. Check your connection and try again.", { method, path, status: null, responseBody: null }, error);
      if (attempt === attempts) throw requestError;
      console.warn("Retrying API request", { method, path, attempt, error });
      await retryDelay(attempt);
      continue;
    }
    if (!response.ok) {
      const responseBody: string = await response.text();
      const requestError: ApiRequestError = new ApiRequestError(
        response.status === 401 ? "Your email or password is incorrect. Please try again."
          : response.status === 403 ? "This account does not have access yet. Please check your approval status."
          : response.status === 409 ? "An account or access request already exists for this email. Please sign in or check your inbox."
          : response.status === 410 ? "This account link is invalid or has expired. Open the latest email or request a new link."
          : response.status === 429 ? "Too many attempts. Please wait a moment before trying again."
          : "The account service could not complete your request. Please try again.",
        { method, path, status: response.status, responseBody },
        undefined,
      );
      if (response.status < 500 || attempt === attempts) throw requestError;
      console.warn("Retrying API request", { method, path, attempt, status: response.status, responseBody });
      await retryDelay(attempt);
      continue;
    }
    if (response.status === 204) return null;
    const responseBody: string = await response.text();
    try {
      const result: unknown = JSON.parse(responseBody);
      return result;
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new ApiResponseError(path, responseBody);
    }
  }
  throw new Error("API retry loop ended without a response.");
}
