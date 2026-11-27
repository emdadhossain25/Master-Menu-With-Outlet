// Our own error type. Services throw this when something is wrong
// on the business side (not found, out of stock etc).
// The error middleware reads statusCode and sends a clean json.
export default class AppError extends Error {
  constructor(message, statusCode = 400, details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(msg, details) {
    return new AppError(msg, 400, details);
  }

  static notFound(msg = 'Resource not found') {
    return new AppError(msg, 404);
  }

  static conflict(msg, details) {
    return new AppError(msg, 409, details);
  }
}
