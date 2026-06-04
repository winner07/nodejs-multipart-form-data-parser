import {
  type WriteStream,
  createWriteStream,
  mkdirSync,
  existsSync,
  rm,
} from 'node:fs';
import { Readable } from 'node:stream';
import type { Buffer } from 'node:buffer';

export class WriteFile {
  #readStream: Readable;
  #writeStream: WriteStream;
  #path: string;

  constructor(path: string, dir: string, onWriteFinish: () => void) {
    this.#path = path;

    this.#readStream = new Readable({
      read() {
        // no-op
      },
    });

    if (!existsSync(dir)) {
      mkdirSync(dir);
    }

    this.#writeStream = createWriteStream(path);
    this.#readStream.pipe(this.#writeStream);

    this.#readStream.on('end', () => {
      this.#readStream.destroy();
    });

    this.#readStream.on('error', (err) => {
      this.#readStream.destroy();
      this.#writeStream.destroy();
      throw new Error('Failed to read data', { cause: err });
    });

    this.#writeStream.on('close', () => {
      onWriteFinish();
    });

    this.#writeStream.on('finish', () => {
      this.#writeStream.destroy();
    });

    this.#writeStream.on('error', (err) => {
      this.#readStream.destroy();
      this.#writeStream.destroy();
      throw new Error('Failed to write data', { cause: err });
    });
  }

  cancelWrite() {
    this.close();
    rm(this.#path, () => {});
  }

  write(data: Buffer | null) {
    this.#readStream.push(data);
  }

  close() {
    this.write(null);
  }
}
