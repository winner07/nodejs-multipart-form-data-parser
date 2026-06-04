import type { ParsedBody } from '../types.ts';

/*declare module 'express-serve-static-core' {
  interface Request {
    fields?: ParsedBody['fields'];
    files?: ParsedBody['files'];
  }
}*/

declare global {
  namespace Express {
    interface Request {
      fields?: ParsedBody['fields'];
      files?: ParsedBody['files'];
    }
  }
}
