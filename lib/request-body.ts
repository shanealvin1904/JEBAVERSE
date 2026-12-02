export class BodyError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function readJSON(req: Request, limit: number) {
  const length = req.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > limit))
    throw new BodyError('Request too large.', 413);
  const reader = req.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          throw new BodyError('Request too large.', 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const raw = new TextDecoder().decode(bytes);
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new BodyError('Invalid JSON request.', 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BodyError('Invalid request body.', 400);
  return { body, raw };
}
