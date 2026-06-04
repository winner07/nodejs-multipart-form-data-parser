import { Buffer } from 'node:buffer';

export interface ParsedFile {
  fieldName: string;
  name: string;
  originalName: string;
  path: string;
  type: string;
  content?: Buffer;
  size: number;
}

export interface ParsedBody {
  fields: Record<string, string | string[]>;
  files: Record<string, ParsedFile[]>;
}

export interface Options {
  maxContentLength: number;
  saveFiles: boolean;
  returnFileContent: boolean;
  uploadDir: string;
  maxFiles: number;
  maxFileSize: number;
  allowFileTypes: string[];
}
