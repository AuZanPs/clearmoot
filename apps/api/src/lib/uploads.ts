import { HttpError } from './core';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']);

/** Read the `file` field of a multipart body: images or a PDF, 5 MB at most. */
export async function readUpload(req: Request): Promise<{ file: File; form: FormData }> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.includes('multipart/form-data'))
    throw new HttpError(415, 'unsupported', 'Send the file as a multipart form.');
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(422, 'invalid', 'Choose a file first.');
  if (file.size > MAX_BYTES) throw new HttpError(413, 'too_large', 'Files can be 5 MB at most.');
  if (!TYPES.has(file.type))
    throw new HttpError(415, 'unsupported', 'Use JPG, PNG, WEBP, HEIC, or PDF.');
  return { file, form };
}

export async function putUpload(bucket: R2Bucket, key: string, file: File) {
  await bucket.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
}
