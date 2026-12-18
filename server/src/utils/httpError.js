// Throw this anywhere in a controller to send a clean error response, for example:
//   throw new HttpError(404, 'Project not found');
// The error handler middleware turns it into JSON with the right status code.
export class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors; // optional list of { field, message }
  }
}
