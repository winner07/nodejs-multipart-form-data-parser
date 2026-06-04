import path from 'node:path';

export class MaxFileSizeError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'MaxFileSizeError';
  }
}

export class MaxFilesError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'MaxFilesError';
  }
}

export class AllowedFileTypeError extends Error {
  constructor(...params) {
    super(...params);
    this.name = 'AllowedFileTypeError';
  }
}

export class FilesValidator {
  maxFileSize(name: string, current: number, max: number) {
    if (current > max) {
      throw new MaxFileSizeError(
        `File "${name}" exceeded maximum file size (${max} bytes) to upload`,
      );
    }
  }

  maxFiles(filesCount: number, max: number) {
    if (filesCount >= max) {
      throw new MaxFilesError(`Exceeded maximum files to upload (${max})`);
    }
  }

  allowedFileType(name: string, allowedTypes: string[], type: string) {
    if (!allowedTypes.length) return;

    if (
      !allowedTypes.includes(type) &&
      !allowedTypes.includes(path.extname(name))
    ) {
      throw new AllowedFileTypeError(
        `File "${name}" of type "${type}" is not allowed to upload`,
      );
    }
  }
}
