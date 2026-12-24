export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export function requireCondition(value: unknown, status: number, code: string, message: string): asserts value {
  if (!value) throw new ApiError(status, code, message);
}
