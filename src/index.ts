import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { MultiPartFormDataParser } from './MultiPartFormDataParser.js';
import { IncomingMessage } from 'node:http';
import type { Options, ParsedBody } from './types.ts';
import type { Request, Response, NextFunction } from 'express';

export * from './types.ts';

const defaultOptions: Options = {
  maxContentLength: Infinity,
  saveFiles: true,
  returnFileContent: false,
  uploadDir: `${tmpdir()}/`,
  maxFiles: Infinity,
  maxFileSize: 200 * 1024 * 1024,
  allowFileTypes: [],
};

class ParsingEmitter extends EventEmitter {}

export class RequestError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'RequestError';
  }
}

export class ContentTypeError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'ContentTypeError';
  }
}

export class ContentLengthError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'ContentLengthError';
  }
}

function handleRequest(
  req: IncomingMessage,
  userOptions: Partial<Options>,
  parsingEmitter: ParsingEmitter,
) {
  process.nextTick(() => {
    const options = { ...defaultOptions, ...userOptions };

    if (!options.saveFiles) {
      options.returnFileContent = true;
    }

    const contentType = req.headers['content-type'] || '';
    const contentLength = req.headers['content-length']
      ? parseInt(req.headers['content-length'])
      : null;

    if (!contentType.startsWith('multipart/form-data')) {
      parsingEmitter.emit(
        'error',
        new ContentTypeError('Content type is not "multipart/form-data"'),
      );
      return;
    }

    if (contentLength && contentLength > options.maxContentLength) {
      parsingEmitter.emit(
        'error',
        new ContentLengthError(
          `Content Length is more than ${options.maxContentLength}`,
        ),
      );
      return;
    }

    let boundary = contentType.split('boundary=')[1] || '';
    boundary = boundary.startsWith('"') ? boundary.slice(1, -1) : boundary;

    const parser = new MultiPartFormDataParser(
      boundary,
      options,
      parsingEmitter,
    );

    req.on('data', (chunk) => {
      try {
        parser.parse(chunk);
      } catch (e) {
        parsingEmitter.emit('error', e);
      }
    });

    req.on('end', () => {
      parser.finish();
    });

    req.on('error', (e) => {
      parsingEmitter.emit(
        'error',
        new RequestError('Something went wrong while requesting data', {
          cause: e,
        }),
      );
    });
  });
}

export function multiParserMiddleware(userOptions: Partial<Options>) {
  return function (req: Request, res: Response, next: NextFunction) {
    const parsingEmitter = new ParsingEmitter();

    handleRequest(req, userOptions, parsingEmitter);

    parsingEmitter.on('finish', (result: ParsedBody) => {
      req.fields = result.fields;
      req.files = result.files;
      next();
    });

    parsingEmitter.on('error', (err) => {
      console.error(err);

      if (
        err instanceof RequestError ||
        err instanceof ContentTypeError ||
        err instanceof ContentLengthError
      ) {
        next();
      }
    });
  };
}

export function multiParser(
  req: IncomingMessage,
  userOptions: Partial<Options>,
) {
  const parsingEmitter = new ParsingEmitter();

  handleRequest(req, userOptions, parsingEmitter);

  return parsingEmitter;
}
