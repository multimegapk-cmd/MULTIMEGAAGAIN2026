import crypto from 'node:crypto';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
};

export function isValidMediaKey(key: string): boolean {
  return /^[a-f0-9-]+\.(png|jpg|webp|gif|ico)$/i.test(key);
}

export function contentTypeFromKey(key: string): string {
  const dot = key.lastIndexOf('.');
  const ext = dot >= 0 ? key.slice(dot).toLowerCase() : '';
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.ico':
      return 'image/x-icon';
    default:
      return 'image/jpeg';
  }
}

export function detectImageSignature(bytes: Uint8Array, expectedExt: string): boolean {
  if (bytes.length < 4) return false;
  if (expectedExt === '.png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (expectedExt === '.jpg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (expectedExt === '.gif') {
    return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  }
  if (expectedExt === '.webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (expectedExt === '.ico') {
    return bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00;
  }
  return false;
}

export async function validateUploadedImage(file: Blob): Promise<{
  key: string;
  contentType: string;
  data: ArrayBuffer;
}> {
  const mime = (file.type || '').toLowerCase();
  const ext = ALLOWED_MIME_EXT[mime];
  if (!ext) {
    throw new Error('Unsupported file type. Only PNG, JPG, WEBP, GIF, and ICO images are allowed.');
  }
  if (file.size <= 0) {
    throw new Error('Uploaded image file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds the 5MB maximum upload size.');
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!detectImageSignature(bytes, ext)) {
    throw new Error('Image file contents do not match the declared image format.');
  }

  const key = `${crypto.randomUUID()}${ext}`;
  return { key, contentType: mime, data: buffer };
}
