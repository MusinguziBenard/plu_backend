/**
 * Quick smoke test for Neon Object Storage.
 * Run: npx ts-node scripts/test-s3.ts
 */
import 'dotenv/config'
import { uploadBuffer, getPresignedUrl, BUCKET } from '../utils/s3'

async function main() {
  console.log('Bucket:', BUCKET)
  console.log('Endpoint:', process.env.AWS_ENDPOINT_URL_S3)

  const buf = Buffer.from('Hello from PLU Neon migration test ' + new Date().toISOString())
  const { key } = await uploadBuffer(buf, {
    folder: 'test',
    filename: 'hello.txt',
    contentType: 'text/plain',
    userId: 'migration-test',
  })
  console.log('Uploaded key:', key)

  const url = await getPresignedUrl(key, 300)
  console.log('Presigned URL (5 min):', url.slice(0, 80) + '...')

  console.log('✅ Object Storage works')
}

main().catch((e) => {
  console.error('❌ Failed:', e)
  process.exit(1)
})
