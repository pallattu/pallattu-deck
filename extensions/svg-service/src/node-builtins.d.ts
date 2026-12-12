// Minimal ambient declarations for Node built-ins used by extensions/svg-service
// so strict TypeScript checks pass without requiring external @types/node.

interface BufferStatic {
  from(value: string, encoding?: string): Uint8Array & { toString(encoding?: string): string };
  from(value: Uint8Array): Uint8Array & { toString(encoding?: string): string };
  concat(list: readonly Uint8Array[], totalLength?: number): Uint8Array & { toString(encoding?: string): string };
  byteLength(value: string, encoding?: string): number;
}

declare const Buffer: BufferStatic;

declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  on?(event: string, listener: () => void): void;
  exit?(code?: number): never;
};

declare module 'node:zlib' {
  export interface ZlibLimits {
    maxOutputLength?: number;
  }
  export function deflateSync(input: Uint8Array | string): Uint8Array & { toString(encoding?: string): string };
  export function inflateSync(input: Uint8Array, options?: ZlibLimits): Uint8Array & { toString(encoding?: string): string };
  export function inflateRawSync(input: Uint8Array, options?: ZlibLimits): Uint8Array & { toString(encoding?: string): string };
}

declare module 'node:crypto' {
  export interface HashDigest {
    update(data: string | Uint8Array): HashDigest;
    digest(encoding: 'hex'): string;
  }
  export function createHash(algorithm: 'sha256'): HashDigest;
}

declare module 'node:http' {
  export interface IncomingMessage {
    method?: string;
    url?: string;
    headers: Record<string, string | string[] | undefined>;
    on(event: 'data', listener: (chunk: Uint8Array) => void): this;
    on(event: 'end', listener: () => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    destroy(error?: Error): this;
  }

  export interface ServerResponse {
    headersSent: boolean;
    writableEnded: boolean;
    writeHead(statusCode: number, headers?: Record<string, string | string[]>): this;
    end(chunk?: string | Uint8Array): this;
  }

  export interface HttpServer {
    listen(port?: number, host?: string, listeningListener?: () => void): this;
    close(callback?: (err?: Error) => void): this;
    address(): string | { port: number; address: string; family: string } | null;
  }

  export function createServer(
    requestListener: (req: IncomingMessage, res: ServerResponse) => void
  ): HttpServer;
}
