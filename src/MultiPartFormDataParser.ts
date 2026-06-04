import { Buffer } from 'node:buffer';
import { EventEmitter } from 'node:events';
import { WriteFile } from './WriteFile.ts';
import type { ParsedBody, Options, ParsedFile } from './types.ts';
import {
  AllowedFileTypeError,
  FilesValidator,
  MaxFilesError,
  MaxFileSizeError,
} from './FilesValidator.ts';
import { ChunkParser } from './ChunkParser.ts';

export class MultiPartFormDataParser {
  parsedBody: ParsedBody = {
    fields: {},
    files: {},
  };

  #delimiter: string;
  #endDelimiter: string;
  #options: Options;
  #chunkParser: ChunkParser;
  #parsingEmitter: EventEmitter;
  #prevPart: null | Buffer = null;
  #files = new Map();
  #emittedFileNames = new Set<string>();
  #lastFieldFileName = '';
  #disallowedFilePartName = new Set<string>();
  #prevPartHeaders: null | Record<string, Record<string, string> | string> =
    null;

  #writeFileStream: null | WriteFile = null;
  #filesValidator: FilesValidator;
  #maxFilesRestriction = false;
  #finished = false;
  #emitedFinish = false;

  constructor(
    boundary: string,
    options: Options,
    parsingEmitter: EventEmitter,
  ) {
    this.#delimiter = `--${boundary}`;
    this.#endDelimiter = `${this.#delimiter}--\r\n`;
    this.#options = options;
    this.#chunkParser = new ChunkParser(this.#delimiter, this.#endDelimiter);
    this.#parsingEmitter = parsingEmitter;
    this.#filesValidator = new FilesValidator();
  }

  #parseHeaders(headers: string[]) {
    const parsed = {};

    if (!headers.length) {
      return parsed;
    }

    for (const header of headers) {
      let [headerName, headerRawValue] = header.split(': ');

      if (!headerName || !headerRawValue) {
        continue;
      }

      headerName = headerName.toLowerCase();

      const params = headerRawValue.split('; ');

      if (params.length > 1) {
        parsed[headerName] = {};

        for (const param of params) {
          let [paramName, paramValue] = param.split('=');
          paramValue = paramValue ? paramValue.slice(1, -1) : '';

          parsed[headerName][paramName] = paramValue;
        }
      } else {
        parsed[headerName] = headerRawValue;
      }
    }

    if (Object.values(parsed).length) {
      this.#prevPartHeaders = parsed;
    }

    return parsed;
  }

  #addPlainPartContent(
    fieldName: string,
    contentBuffer: Buffer,
    isNew: boolean,
  ) {
    const partContent = contentBuffer.toString();

    if (isNew) {
      const currentFieldContent = this.parsedBody.fields[fieldName];

      this.parsedBody.fields[fieldName] = currentFieldContent
        ? (Array.isArray(currentFieldContent)
            ? currentFieldContent
            : [currentFieldContent]
          ).concat(partContent)
        : partContent;
    } else {
      let currentFieldItem = Array.isArray(this.parsedBody.fields[fieldName])
        ? this.parsedBody.fields[fieldName].at(-1)
        : this.parsedBody.fields[fieldName];

      if (currentFieldItem) {
        currentFieldItem += partContent;

        if (Array.isArray(this.parsedBody.fields[fieldName])) {
          this.parsedBody.fields[fieldName][
            this.parsedBody.fields[fieldName].length - 1
          ] = currentFieldItem;
        } else {
          this.parsedBody.fields[fieldName] = currentFieldItem;
        }
      }
    }
  }

  #closeLastFile() {
    if (this.#options.saveFiles) {
      const writeFileStream = this.#writeFileStream;

      if (writeFileStream) {
        writeFileStream.close();
      }
    }
  }

  #emitFinish() {
    if (!this.#files.size && this.#finished && !this.#emitedFinish) {
      this.#emitedFinish = true;
      this.#parsingEmitter.emit('finish', this.parsedBody);
      this.clear();
    }
  }

  #emitFile(fieldFileName: string) {
    const file = this.#files.get(fieldFileName);

    if (file && !this.#emittedFileNames.has(file.name)) {
      this.#parsingEmitter.emit('file', file);
      this.#emittedFileNames.add(file.name);

      if (!this.parsedBody.files[file.fieldName]) {
        this.parsedBody.files[file.fieldName] = [];
      }

      this.parsedBody.files?.[file.fieldName]?.push(file);
      this.#files.delete(fieldFileName);
      this.#emitFinish();
    }
  }

  #cancelFilePartContent(fieldFileName: string) {
    this.#disallowedFilePartName.add(fieldFileName);

    if (this.#options.saveFiles) {
      const writeFileStream = this.#writeFileStream;

      if (writeFileStream) {
        writeFileStream.cancelWrite();
      }
    }

    this.#files.delete(fieldFileName);
    this.#emitFinish();
  }

  #addFilePartContent(
    fieldName: string,
    fileName: string,
    fileType: string,
    contentBuffer: Buffer,
    isNew: boolean,
  ) {
    try {
      if (isNew) {
        if (this.#options.saveFiles) {
          this.#closeLastFile();
        } else {
          this.#emitFile(this.#lastFieldFileName);
        }

        this.#filesValidator.maxFileSize(
          fileName,
          contentBuffer.length,
          this.#options.maxFileSize,
        );

        const uniqPrefix = `${Date.now()}_${Math.round(Math.random() * 9999999)}`;
        const writeFileName = `${uniqPrefix}_${fileName}`;
        const writePath = `${this.#options.uploadDir}${writeFileName}`;

        const partContent: ParsedFile = {
          fieldName,
          name: writeFileName,
          originalName: fileName,
          path: writePath,
          type: fileType,
          size: contentBuffer.length,
        };

        if (this.#options.returnFileContent) {
          partContent.content = contentBuffer;
        }

        this.#files.set(`${fieldName}_${fileName}`, partContent);

        if (this.#options.saveFiles) {
          const writeFileStream = new WriteFile(
            partContent.path,
            this.#options.uploadDir,
            () => {
              this.#emitFile(`${fieldName}_${fileName}`);
            },
          );

          this.#writeFileStream = writeFileStream;
          writeFileStream.write(contentBuffer);
        }
      } else {
        const file = this.#files.get(`${fieldName}_${fileName}`);

        if (file) {
          this.#filesValidator.maxFileSize(
            fileName,
            file.size + contentBuffer.length,
            this.#options.maxFileSize,
          );

          if (this.#options.returnFileContent && file.content) {
            file.content = Buffer.concat([file.content, contentBuffer]);
          }

          file.size += contentBuffer.length;
        }

        if (this.#options.saveFiles) {
          const writeFileStream = this.#writeFileStream;

          if (writeFileStream) {
            writeFileStream.write(contentBuffer);
          }
        }
      }

      this.#lastFieldFileName = `${fieldName}_${fileName}`;
    } catch (e) {
      if (e instanceof MaxFileSizeError) {
        this.#cancelFilePartContent(`${fieldName}_${fileName}`);
      }

      throw e;
    }
  }

  #parseChunkParts(parts: Buffer[]) {
    for (const partBuffer of parts) {
      let delimiterBreakIndex = partBuffer.indexOf('\r\n');
      delimiterBreakIndex =
        delimiterBreakIndex !== -1 &&
        delimiterBreakIndex <= this.#delimiter.length
          ? delimiterBreakIndex
          : -1;

      const isNewPart = this.#delimiter.endsWith(
        partBuffer
          .subarray(
            0,
            delimiterBreakIndex !== -1
              ? delimiterBreakIndex
              : this.#delimiter.length,
          )
          .toString(),
      );

      const headersBreakIndex = isNewPart ? partBuffer.indexOf('\r\n\r\n') : -1;

      const rawHeaders = isNewPart
        ? partBuffer
            .subarray(delimiterBreakIndex + 2, headersBreakIndex)
            .toString()
            .split('\r\n')
        : [];

      const headers = isNewPart
        ? this.#parseHeaders(rawHeaders)
        : this.#prevPartHeaders;

      const fieldName = headers?.['content-disposition']?.name;
      const fileName = headers?.['content-disposition']?.filename || null;
      const fileType = headers?.['content-type'] || null;

      const contentBuffer = isNewPart
        ? partBuffer.subarray(headersBreakIndex + 4, partBuffer.length)
        : partBuffer;

      if (fileName) {
        try {
          if (isNewPart) {
            this.#filesValidator.maxFiles(
              this.#files.size,
              this.#options.maxFiles,
            );
            this.#filesValidator.allowedFileType(
              fileName,
              this.#options.allowFileTypes,
              fileType,
            );
          }

          if (
            !this.#maxFilesRestriction &&
            !this.#disallowedFilePartName.has(`${fieldName}_${fileName}`)
          ) {
            this.#addFilePartContent(
              fieldName,
              fileName,
              fileType,
              contentBuffer,
              isNewPart,
            );
          }
        } catch (e) {
          if (e instanceof AllowedFileTypeError) {
            this.#disallowedFilePartName.add(`${fieldName}_${fileName}`);
          }

          if (e instanceof MaxFilesError) {
            this.#maxFilesRestriction = true;
          }

          this.#parsingEmitter.emit('error', e);
        }
      } else {
        this.#addPlainPartContent(fieldName, contentBuffer, isNewPart);
      }
    }
  }

  parse(chunkBuffer: Buffer) {
    const resultChunkBuffer = this.#prevPart
      ? Buffer.concat([this.#prevPart, chunkBuffer])
      : chunkBuffer;

    this.#prevPart = null;
    const parts = this.#chunkParser.parse(resultChunkBuffer);

    this.#parseChunkParts(parts);
  }

  finish() {
    this.#finished = true;

    if (this.#options.saveFiles) {
      this.#closeLastFile();
    } else {
      this.#emitFile(this.#lastFieldFileName);
    }

    this.#emitFinish();
  }

  clear() {
    this.parsedBody = {
      fields: {},
      files: {},
    };

    this.#writeFileStream = null;
    this.#prevPart = null;
    this.#prevPartHeaders = null;
    this.#delimiter = '';
    this.#endDelimiter = '';
    this.#emittedFileNames.clear();
    this.#lastFieldFileName = '';
    this.#disallowedFilePartName.clear();
    this.#maxFilesRestriction = false;
    this.#finished = false;
    this.#emitedFinish = false;
  }
}
