const { AppError } = require('../middleware/errorMiddleware');

/**
 * Parses comma-separated allowed React frontend origins from CLIENT_URL.
 */
const getAllowedOrigins = () =>
  (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

/**
 * Shared CORS origin validator used by both Express HTTP routes and
 * Socket.IO connection handshakes.
 */
const validateCorsOrigin = (origin, callback) => {
  const allowedOrigins = getAllowedOrigins();

  // Allow non-browser requests without an Origin header (e.g., curl, health checks)
  // as well as explicitly configured frontend origins.
  if (!origin || allowedOrigins.includes(origin)) {
    return callback(null, true);
  }

  return callback(new AppError(`CORS policy: origin '${origin}' is not allowed`, 403));
};

module.exports = {
  getAllowedOrigins,
  validateCorsOrigin,
};
