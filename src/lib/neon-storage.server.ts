import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomBytes } from 'node:crypto';
import { unlinkSync } from 'node:fs';
import { join } from 'node:path';

export const MEDIA_BUCKET = 'restaurant-media';

let _s3: S3Client | undefined;

function getS3Client(): S3Client {
  if (_s3) return _s3;
  const endpoint = process.env['AWS_ENDPOINT_URL_S3'];
  const region = process.env['AWS_REGION'] || 'ap-southeast-1';
  const accessKeyId = process.env['AWS_ACCESS_KEY_ID'];
  const secretAccessKey = process.env['AWS_SECRET_ACCESS_KEY'];

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Neon Object Storage credentials (AWS_*) are missing in environment.');
  }

  _s3 = new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  return _s3;
}

export function getPublicObjectUrl(storageKey: string): string {
  const endpoint = (process.env['AWS_ENDPOINT_URL_S3'] || '').replace(/\/+$/, '');
  return `${endpoint}/${MEDIA_BUCKET}/${storageKey}`;
}

/** Generate a presigned PUT URL for direct browser WebP upload to Neon Object Storage. */
export async function createPresignedWebPUpload(folder: 'menu' | 'gallery' | 'team'): Promise<{
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}> {
  const s3 = getS3Client();
  const suffix = randomBytes(6).toString('hex');
  const storageKey = `${folder}/${Date.now()}-${suffix}.webp`;

  const command = new PutObjectCommand({
    Bucket: MEDIA_BUCKET,
    Key: storageKey,
    ContentType: 'image/webp',
    CacheControl: 'public, max-age=31536000, immutable',
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
  return {
    uploadUrl,
    storageKey,
    publicUrl: getPublicObjectUrl(storageKey),
  };
}

/** Delete an object from Neon Object Storage (or local fallback disk) when a photo is replaced or removed. */
export async function deleteStorageObject(storageKey: string | null | undefined): Promise<void> {
  const key = storageKey?.trim();
  if (!key) return;
  if (key.startsWith('local:')) {
    const rel = key.slice(6);
    if (/^(menu|gallery)\/[a-zA-Z0-9_-]+\.webp$/.test(rel)) {
      try {
        unlinkSync(join(process.cwd(), 'public', 'uploads', rel));
      } catch {
        // File already removed
      }
    }
    return;
  }
  const s3 = getS3Client();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: MEDIA_BUCKET,
      Key: key,
    }),
  );
}
