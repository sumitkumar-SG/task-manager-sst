/**
 * An Error that carries an HTTP status code.
 *
 * The service layer throws these for expected failures (validation, missing
 * records). Controllers catch them and translate the `statusCode`/`message`
 * into a standard error response. Anything that is NOT an HttpError is treated
 * as an unexpected 500 so we never leak internal details to clients.
 */
export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const unauthorized = (message = "Unauthorized") => new HttpError(401, message);
export const notFound = (message) => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);
