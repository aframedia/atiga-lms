export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(message: string, status = 500) {
  return { error: message, status };
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
