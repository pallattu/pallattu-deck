import { deflateSync, inflateRawSync, inflateSync } from 'node:zlib';

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

export class PayloadError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'PayloadError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function encodeDiagramPayload(source: string): string {
  const compressed = deflateSync(Buffer.from(source, 'utf8'));
  return compressed
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function decodeDiagramPayload(
  encoded: string,
  maxEncodedBytes = 65_536,
  maxDecodedBytes = 65_536
): string {
  if (!encoded) {
    throw new PayloadError(400, 'EMPTY_PAYLOAD', 'Encoded diagram payload is empty.');
  }
  if (encoded.length > maxEncodedBytes) {
    throw new PayloadError(
      413,
      'ENCODED_PAYLOAD_TOO_LARGE',
      `Encoded diagram payload exceeds ${maxEncodedBytes} characters.`
    );
  }
  if (!BASE64URL_RE.test(encoded)) {
    throw new PayloadError(
      400,
      'INVALID_BASE64URL',
      'Encoded diagram payload contains invalid base64url characters.'
    );
  }

  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = Buffer.from(padded, 'base64');

  const isTooLargeErr = (err: unknown): boolean => {
    const code = (err as { code?: unknown } | null)?.code;
    const msg = err instanceof Error ? err.message : String(err);
    return code === 'ERR_BUFFER_TOO_LARGE' || /Cannot create a Buffer larger|maxOutputLength/i.test(msg);
  };

  try {
    return inflateSync(raw, { maxOutputLength: maxDecodedBytes }).toString('utf8');
  } catch (zlibErr) {
    if (isTooLargeErr(zlibErr)) {
      throw new PayloadError(
        413,
        'DECODED_PAYLOAD_TOO_LARGE',
        `Decoded diagram source exceeds ${maxDecodedBytes} bytes.`
      );
    }
    try {
      return inflateRawSync(raw, { maxOutputLength: maxDecodedBytes }).toString('utf8');
    } catch (rawErr) {
      if (isTooLargeErr(rawErr)) {
        throw new PayloadError(
          413,
          'DECODED_PAYLOAD_TOO_LARGE',
          `Decoded diagram source exceeds ${maxDecodedBytes} bytes.`
        );
      }
      throw new PayloadError(
        400,
        'INVALID_COMPRESSED_PAYLOAD',
        'Encoded diagram payload is not a valid deflate or zlib stream.'
      );
    }
  }
}
