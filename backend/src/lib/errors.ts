/** Errors carry the HTTP status the frontend api-client already maps to messages (401/403/409/410/429). */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown): HttpError => new HttpError(400, "bad_request", message, details);
export const unauthorized = (message = "Authentication required."): HttpError => new HttpError(401, "unauthorized", message);
export const forbidden = (message = "You do not have access to this resource."): HttpError => new HttpError(403, "forbidden", message);
export const notFound = (message = "Not found."): HttpError => new HttpError(404, "not_found", message);
export const conflict = (message: string): HttpError => new HttpError(409, "conflict", message);
export const gone = (message = "This link is invalid or has expired."): HttpError => new HttpError(410, "gone", message);
export const unprocessable = (message: string, details?: unknown): HttpError => new HttpError(422, "unprocessable", message, details);
export const tooMany = (): HttpError => new HttpError(429, "too_many_requests", "Too many attempts. Please wait a moment before trying again.");
