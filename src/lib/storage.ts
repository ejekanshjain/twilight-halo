import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { createId } from '@paralleldrive/cuid2'
import { and, eq, lt } from 'drizzle-orm'
import { db } from '~/db'
import { fileUploadsTable } from '~/db/schema'
import { env } from '~/env'
import {
  PRESIGNED_URL_TTL_SECONDS,
  TEMP_CLEANUP_THRESHOLD_MS
} from './constants'

/*
R2 Policy need to be set
[
  {
    "AllowedOrigins": [
      "http://localhost:3000"
    ],
    "AllowedMethods": [
      "PUT"
    ],
    "AllowedHeaders": [
      "content-type",
      "content-length"
    ]
  }
]
*/

/** Returns true when all five R2 env vars are present, enabling R2 mode. When false, the app falls back to base64 dev mode. */
export function isR2Configured(): boolean {
  return !!(
    env.R2_ACCOUNT_ID &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    env.R2_BUCKET_NAME &&
    env.R2_PUBLIC_URL
  )
}

let _r2Client: S3Client | null = null

function getR2Client(): S3Client {
  if (_r2Client) return _r2Client

  const configured = isR2Configured()
  if (!configured) {
    throw new Error('R2 storage is not configured')
  }

  _r2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!
    }
  })

  return _r2Client
}

/**
 * Deletes a file from R2 and removes its tracking record from the DB.
 *
 * Used when replacing a file (via {@link confirmUpload}) or during cleanup.
 * @throws If the R2 delete request fails.
 */
export async function deleteFile(key: string): Promise<void> {
  const client = getR2Client()
  await client.send(
    new DeleteObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key
    })
  )

  await db.delete(fileUploadsTable).where(eq(fileUploadsTable.key, key))
}

/**
 * Generates a presigned PUT URL for direct client-to-R2 upload and records
 * the upload as temporary in the DB.
 *
 * The returned `uploadUrl` is valid for {@link PRESIGNED_URL_TTL_SECONDS} seconds.
 * The caller must PUT the file directly to that URL from the client, then call
 * {@link confirmUpload} with the returned `fileId` once the resource is saved.
 *
 * @throws If R2 is not configured or the DB insert fails.
 */
export async function generateUploadUrl(params: {
  filename: string
  mimeType: string
  size: number
  uploadedBy: string
  restaurantId?: string
}): Promise<{
  uploadUrl: string
  key: string
}> {
  const ext = params.filename.split('.').pop()?.toLowerCase() ?? 'bin'
  const folder = params.restaurantId
    ? `uploads/restaurants/${params.restaurantId}`
    : `uploads/misc`

  const fileId = createId()
  const key = `${folder}/${fileId}.${ext}`

  const client = getR2Client()
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: env.R2_BUCKET_NAME!,
      Key: key,
      ContentType: params.mimeType,
      ContentLength: params.size
    }),
    { expiresIn: PRESIGNED_URL_TTL_SECONDS }
  )

  await db.insert(fileUploadsTable).values({
    id: `file_upload_${fileId}`,
    key,
    originalName: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    isTemp: true,
    uploadedBy: params.uploadedBy,
    restaurantId: params.restaurantId ?? null
  })

  return { uploadUrl, key }
}

/**
 * Marks a previously temporary upload as confirmed and optionally deletes the
 * file that it replaces.
 *
 * Call this inside the server action that saves the resource (e.g. restaurant
 * settings, menu item upsert) after the form data has been validated.
 *
 * Old-file deletion is best-effort — a failure there does not throw so it
 * cannot block the save.
 *
 * @param newKey - R2 object key of the newly uploaded file (stored in the resource field).
 * @param oldKey - R2 key of the file being replaced, if any.
 */
export async function confirmUpload(
  newKey: string,
  oldKey?: string | null
): Promise<void> {
  await db
    .update(fileUploadsTable)
    .set({ isTemp: false })
    .where(eq(fileUploadsTable.key, newKey))

  if (oldKey && isR2Configured()) {
    await deleteFile(oldKey).catch(() => {
      // Non-fatal: old file cleanup failure should not block the save
    })
  }
}

/**
 * Returns true when `value` is an R2 object key — i.e. not a base64 data URL,
 * not an absolute https URL, and not null/undefined.
 */
export function isR2Key(value: string | null | undefined): value is string {
  return !!value && !value.startsWith('data:') && !value.startsWith('https://')
}

/**
 * Resolves a stored image value to a renderable URL.
 *
 * Image fields (`logoUrl`, `imageUrl`, etc.) hold one of four shapes:
 * - R2 object key (prod) → prepends `R2_PUBLIC_URL`
 * - `data:` base64 string (dev, no R2 credentials) → returned as-is
 * - `https://` absolute URL (external) → returned as-is
 * - `null` / `undefined` → returns `null`
 */
export function resolveImageUrl(
  value: string | null | undefined
): string | null {
  if (!value) return null
  if (!isR2Key(value)) return value
  if (!isR2Configured()) return null
  return `${env.R2_PUBLIC_URL}/${value}`
}

/**
 * Deletes all temporary uploads older than {@link TEMP_CLEANUP_THRESHOLD_MS}
 * from both R2 and the DB.
 *
 * Intended for the `cleanup-temp-uploads` script. Individual file errors are
 * caught and counted rather than thrown so a single failure does not abort the
 * entire batch.
 *
 * @returns Count of successfully deleted files and count of errors.
 */
export async function cleanupTempUploads(): Promise<{
  deleted: number
  errors: number
}> {
  const threshold = new Date(Date.now() - TEMP_CLEANUP_THRESHOLD_MS)

  const stale = await db
    .select({ id: fileUploadsTable.id, key: fileUploadsTable.key })
    .from(fileUploadsTable)
    .where(
      and(
        eq(fileUploadsTable.isTemp, true),
        lt(fileUploadsTable.createdAt, threshold)
      )
    )

  let deleted = 0
  let errors = 0

  for (const file of stale) {
    try {
      await deleteFile(file.key)
      deleted++
    } catch {
      errors++
    }
  }

  return { deleted, errors }
}
