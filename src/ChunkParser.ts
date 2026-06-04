import { Buffer } from 'node:buffer';

export class ChunkParser {
  #delimiter: string;
  #endDelimiter: string;
  #prevPart: null | Buffer = null;

  constructor(delimiter: string, endDelimiter: string) {
    this.#delimiter = delimiter;
    this.#endDelimiter = endDelimiter;
  }

  #getEndDelimiterIndex(chunkBuffer: Buffer) {
    const lastLine = /\s{2}([\w-]+)\s{0,2}$/.exec(
      chunkBuffer
        .subarray(chunkBuffer.length - this.#endDelimiter.length - 2)
        .toString(),
    );

    if (
      lastLine?.[1] &&
      lastLine[1].length >= 4 &&
      this.#endDelimiter.startsWith(lastLine[1])
    ) {
      return chunkBuffer.length - this.#endDelimiter.length + lastLine.index;
    }

    return -1;
  }

  #getChunkPartIndexes(chunkBuffer: Buffer) {
    const endDelimiter = this.#getEndDelimiterIndex(chunkBuffer);
    const indexes = [0];
    let start = 1;
    let indexBoundary;

    while (
      (indexBoundary = chunkBuffer.indexOf(this.#delimiter, start)) !== -1
    ) {
      start = indexBoundary + this.#delimiter.length;
      indexes.push(indexBoundary);
    }

    if (endDelimiter !== -1 && endDelimiter !== indexes.at(-1)) {
      indexes[indexes.length - 1] = endDelimiter;
    }

    return indexes;
  }

  #isBrokenPart(partBuffer: Buffer) {
    const firstLine = /^\s{0,2}([\w-]+)\s{0,2}/.exec(
      partBuffer.subarray(0, this.#delimiter.length + 2).toString(),
    );

    if (!firstLine) return false;

    const headersDelimiterIndex = partBuffer.indexOf('\r\n\r\n');

    return (
      this.#delimiter === firstLine[1] &&
      (headersDelimiterIndex === -1 ||
        headersDelimiterIndex + 4 === partBuffer.length)
    );
  }

  #getChunkParts(chunkBuffer: Buffer, partIndexes: number[]) {
    const parts: Buffer[] = [];

    for (let i = 0; i < partIndexes.length; i++) {
      const start = partIndexes[i];
      const endIndex = partIndexes[i + 1];
      const end =
        endIndex && endIndex !== chunkBuffer.length
          ? endIndex - 2
          : chunkBuffer.length;
      const partBuffer = chunkBuffer.subarray(start, end);

      if (
        i === partIndexes.length - 1 &&
        partBuffer.length <= this.#endDelimiter.length + 2 &&
        (this.#endDelimiter.indexOf(partBuffer.toString()) !== -1 ||
          partBuffer.toString().indexOf(this.#endDelimiter) !== -1)
      ) {
        continue;
      }

      if (this.#isBrokenPart(partBuffer)) {
        this.#prevPart = partBuffer;
        continue;
      }

      if (partBuffer.length) parts.push(partBuffer);
    }

    return parts;
  }

  parse(chunkBuffer: Buffer) {
    const resultChunkBuffer = this.#prevPart
      ? Buffer.concat([this.#prevPart, chunkBuffer])
      : chunkBuffer;

    this.#prevPart = null;

    const partIndexes = this.#getChunkPartIndexes(resultChunkBuffer);

    return this.#getChunkParts(resultChunkBuffer, partIndexes);
  }
}
