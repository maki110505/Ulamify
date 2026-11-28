import { ZodError } from 'zod';
export class HttpError extends Error {
  constructor(status, message, fields) {super(message); this.status = status; if (fields) this.fields = fields;}
}
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({success: false, error: {message: 'This account or contribution already exists.'}});
  if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({success: false, error: {message: 'This photo is still in use. Refresh and try again.'}});
  if (['ER_NO_REFERENCED_ROW', 'ER_NO_REFERENCED_ROW_2'].includes(error.code)) return res.status(409).json({success: false, error: {message: 'The related content changed. Refresh and try again.'}});
  if (error instanceof ZodError) return res.status(400).json({success: false, error: {message: 'Please check the highlighted fields.', fields: error.issues.map(issue => ({path: issue.path.join('.'), message: issue.message,
    // Only public validation metadata is sent, never the rejected input.
    validation: {code: issue.code, origin: issue.origin, minimum: issue.minimum, maximum: issue.maximum, format: issue.format}}))}});
  const status = error.status >= 400 && error.status <= 599 ? error.status : 500;
  if (status >= 500) console.error(`[${req.method} ${req.path}]`, error.message);
  res.status(status).json({success: false, error: {message: status >= 500 ? 'Something went wrong. Please try again.' : error.type === 'entity.parse.failed' ? 'Send valid JSON.' : error.message,
    ...(status < 500 && error instanceof HttpError && error.fields ? {fields: error.fields} : {})}});
}
