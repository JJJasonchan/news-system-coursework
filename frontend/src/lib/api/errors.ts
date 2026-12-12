export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly data: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function pageRequestErrorStatus(error: unknown): 500 | 503 | null {
  if (!(error instanceof ApiError)) return null;
  return error.status === 500 || error.status === 503 ? error.status : null;
}
