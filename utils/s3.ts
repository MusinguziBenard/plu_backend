import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { v4 as uuidv4 } from 'uuid'

const s3 = new S3Client({
  region: process.env.AWS_REGION || 'eu-central-1',
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
  forcePathStyle: true,
  // Avoid checksum issues with some S3-compatible stores
  requestChecksumCalculation: 'WHEN_REQUIRED',
})

const BUCKET = process.env.NEON_BUCKET || 'uploads'

export { s3, BUCKET }

/**
 * Upload a buffer to the private Neon Object Storage bucket.
 * Returns the object key (store this in DB, not a permanent public URL).
 */
export async function uploadBuffer(
  buffer: Buffer,
  options: {
    folder?: string
    filename?: string
    contentType?: string
    userId?: string
  } = {}
): Promise<{ key: string; bucket: string }> {
  const ext = options.filename?.split('.').pop() || 'jpg'
  const key = [
    options.folder || 'uploads',
    options.userId || 'anon',
    `${uuidv4()}.${ext}`,
  ].join('/')

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: options.contentType || 'application/octet-stream',
    })
  )

  return { key, bucket: BUCKET }
}

/**
 * Generate a short-lived presigned GET URL for a private object.
 * Default expiry: 1 hour.
 */
export async function getPresignedUrl(
  key: string,
  expiresInSeconds = 3600,
  signingDate?: Date
): Promise<string> {
  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
    }),
    { expiresIn: expiresInSeconds, ...(signingDate ? { signingDate } : {}) }
  )
  return url
}

/**
 * Delete an object (e.g. when user changes avatar).
 */
export async function deleteObject(key: string): Promise<void> {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  )
}
