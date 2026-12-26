import { isNetworkError, reportFetchOutcome, reportFetchSuccess } from "@/lib/connectivity";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

/** Clerk's getToken, from useAuth(). */
export type GetToken = () => Promise<string | null>;

/** There is no session to send a request with, at least for now. */
export class NotSignedInError extends Error {}

/** An error reply from the backend, for callers that need to know which. */
export class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Signed out for now, asked to slow down, or a server that is down or restarting. */
const TEMPORARY_STATUSES = [401, 408, 429, 502, 503, 504];

/** Whether a request failed for a reason that should pass, rather than being refused. */
export function canRetryLater(error: unknown): boolean {
  return (
    isNetworkError(error) ||
    error instanceof NotSignedInError ||
    (error instanceof HttpError && TEMPORARY_STATUSES.includes(error.status))
  );
}

/** Whether the backend says it has no such thing, so for example it is already deleted. */
export const isGone = (error: unknown) => error instanceof HttpError && error.status === 404;

/** The backend's own explanation, if it gave one. Rejected fields are listed instead of a message. */
async function explanation(response: Response): Promise<string | undefined> {
  const reply = await response.json().catch(() => null);
  const fields: { message?: string }[] = Array.isArray(reply?.fieldErrors) ? reply.fieldErrors : [];
  return reply?.message || fields.map(({ message }) => message).filter(Boolean).join(". ") || undefined;
}

type Request = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON. */
  body?: unknown;
  /** What to tell the user if the backend refuses without saying why, e.g. "Failed to load tasks". */
  failure: string;
};

/**
 * Sends one request to the backend as the signed-in user. The only place that does.
 *
 * Resolves to the reply, or undefined if it is empty. Rejects with a HttpError for an error reply,
 * a NotSignedInError without a session, or the browser's own error if the backend can't be reached.
 */
export async function request<T = void>(path: string, getToken: GetToken, { method = "GET", body, failure }: Request): Promise<T> {
  // Clerk can also throw here, e.g. when it can't refresh the token while offline.
  const token = await getToken().catch(() => null);
  if (!token) throw new NotSignedInError("No authentication token available");

  let response: Response;
  try {
    response = await fetch(BASE_URL + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    reportFetchSuccess();
  } catch (error) {
    reportFetchOutcome(BASE_URL, error);
    throw error;
  }

  if (!response.ok) {
    throw new HttpError((await explanation(response)) ?? `${failure} (${response.status})`, response.status);
  }
  const reply = await response.text();
  return (reply ? JSON.parse(reply) : undefined) as T;
}

/** The same for a list, which the backend leaves out of its reply when there is nothing in it. */
export async function requestList<T>(path: string, getToken: GetToken, failure: string): Promise<T[]> {
  return (await request<T[] | undefined>(path, getToken, { failure })) ?? [];
}
