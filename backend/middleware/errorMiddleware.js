/**
 * Operational error class carrying an explicit HTTP status code.
 */
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Catch-all middleware for unmatched API routes.
 * Forwards a 404 AppError into the centralized error handler.
 */
const notFound = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

/**
 * Centralized Express error-handling middleware.
 * Normalizes body-parser, Mongoose, and application errors into consistent JSON responses.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode =
    err.statusCode ||
    err.status ||
    (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';
  let isClientError = Boolean(err.isOperational) || statusCode < 500;

  // Handle oversized JSON payloads rejected by express.json().
  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request payload is too large';
    isClientError = true;
  }

  // Handle malformed JSON payloads rejected by express.json().
  if (
    err.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && err.status === 400 && 'body' in err)
  ) {
    statusCode = 400;
    message = 'Invalid JSON payload in request body';
    isClientError = true;
  }

  // Handle invalid MongoDB ObjectId values passed in route params.
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
    isClientError = true;
  }

  // Handle Mongoose schema validation failures.
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(', ');
    isClientError = true;
  }

  // Handle MongoDB unique index conflicts.
  if (err.code === 11000) {
    statusCode = 409;
    message = 'Duplicate value entered for a unique field';
    isClientError = true;
  }

  if (statusCode >= 500) {
    console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl}:`, err.message);
    // Avoid exposing internal database/driver exception details in production.
    if (!isClientError && process.env.NODE_ENV === 'production') {
      message = 'Internal Server Error';
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    // Expose stack traces only during local development.
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

module.exports = {
  AppError,
  notFound,
  errorHandler,
};
