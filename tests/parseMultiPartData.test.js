import { tmpdir } from 'node:os';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { MultiPartFormDataParser } from '../src2/MultiPartFormDataParser.ts';

const boundary = '--FormBoundary123456';
const textFileBuffer = readFileSync('./text.txt');
const requestBuffer = Buffer.concat([
  Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="username"\r\n\r\nJoe\r\n--${boundary}\r\nContent-Disposition: form-data; name="email"\r\n\r\nJoe@mail.com\r\n--${boundary}\r\nContent-Disposition: form-data; name="fruits"\r\n\r\nOrange\r\n--${boundary}\r\nContent-Disposition: form-data; name="fruits"\r\n\r\nApple\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="simple-text.txt"\r\nContent-Type: text/plain\r\n\r\n`,
  ),
  textFileBuffer,
  Buffer.from(`\r\n--${boundary}--\r\n`),
]);

const parser = new MultiPartFormDataParser(boundary, {
  uploadDir: `${tmpdir()}/`,
});

parser.parse(requestBuffer);
console.log(parser.parsedBody);
