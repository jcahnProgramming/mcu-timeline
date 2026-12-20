// Packs whole numbers into as few bits as possible, for share links.

/** Thrown when there is nothing left to read. Cut-off links are caught by their checksum first. */
export class OutOfBitsError extends Error {}

export class BitWriter {
  private bytes: number[] = []
  private length = 0

  bit(on: boolean | number) {
    if (this.length % 8 === 0) this.bytes.push(0)
    if (on) this.bytes[this.bytes.length - 1]! |= 0x80 >> this.length % 8
    this.length++
  }

  /** The lowest `width` bits of a number, highest first. */
  fixed(value: number, width: number) {
    for (let i = width - 1; i >= 0; i--) this.bit(Math.floor(value / 2 ** i) % 2)
  }

  /** Any number from 0. Small ones take few bits (Elias gamma). */
  count(value: number) {
    const width = Math.floor(Math.log2(value + 1))
    for (let i = 0; i < width; i++) this.bit(0)
    this.fixed(value + 1, width + 1)
  }

  text(value: string) {
    const bytes = new TextEncoder().encode(value)
    this.count(bytes.length)
    for (const byte of bytes) this.fixed(byte, 8)
  }

  finish = () => Uint8Array.from(this.bytes)
}

export class BitReader {
  private at = 0
  private readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }

  bit(): number {
    const byte = this.bytes[this.at >> 3]
    if (byte === undefined) throw new OutOfBitsError()
    return (byte >> (7 - (this.at++ % 8))) & 1
  }

  fixed(width: number): number {
    let value = 0
    for (let i = 0; i < width; i++) value = value * 2 + this.bit()
    return value
  }

  count(): number {
    let width = 0
    while (this.bit() === 0) if (++width > 32) throw new OutOfBitsError()
    return 2 ** width + this.fixed(width) - 1
  }

  text(): string {
    const length = this.count()
    if (length > this.bytes.length) throw new OutOfBitsError()
    return new TextDecoder().decode(Uint8Array.from({ length }, () => this.fixed(8)))
  }
}

export const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

/** Takes only what toBase64Url can have written. */
export const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
