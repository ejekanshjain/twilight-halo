/**
 * Contract tests for R2 presigned PUTs.
 *
 * These do not call a real bucket. They sign with dummy credentials and assert
 * the URL shape that production generateUploadUrl relies on (C-3, H-6).
 */
import { describe, expect, test } from 'bun:test'
import { createR2Client, presignPutObjectUrl } from '~/lib/storage'

describe('R2 presigned PUT contract', () => {
  test('pins content-type in signed headers and omits empty-body CRC32', async () => {
    const client = createR2Client({
      accountId: 'test-account-id',
      accessKeyId: 'AKIAEXAMPLEKEY000000',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
    })

    const uploadUrl = await presignPutObjectUrl(client, {
      bucket: 'test-bucket',
      key: 'uploads/restaurants/restaurant_x/file.png',
      contentType: 'image/png',
      contentLength: 1024,
      expiresIn: 300
    })

    const signed = new URL(uploadUrl)
    const signedHeaders = (
      signed.searchParams.get('X-Amz-SignedHeaders') ?? ''
    ).split(';')

    expect(signedHeaders).toContain('content-type')
    expect(signedHeaders).toContain('content-length')
    expect(signedHeaders).toContain('host')

    // SDK default flexible checksums sign CRC32 of zero bytes (AAAAAA==).
    // WHEN_REQUIRED must keep those params out of the presigned URL.
    expect(signed.searchParams.get('x-amz-checksum-crc32')).toBeNull()
    expect(signed.searchParams.get('x-amz-sdk-checksum-algorithm')).toBeNull()
  })
})
