import 'server-only'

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
  R2_UPLOAD_EXTENSION_BY_MIME_TYPE,
  TEMP_CLEANUP_THRESHOLD_MS,
  type R2UploadMimeType
} from './constants'
import { AppError, AppErrorCode } from './errors'
import {
  canPersistImageValue,
  isDataImageUrl,
  isR2ObjectKey
} from './image-url'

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

/**
 * Builds the R2 S3 client. Exported so presign contract tests use the same
 * checksum settings as production.
 *
 * `requestChecksumCalculation: 'WHEN_REQUIRED'` avoids signing
 * `x-amz-checksum-crc32=AAAAAA==` (empty body) into presigned PUTs, which
 * breaks non-empty uploads on backends that validate the header.
 */
export function createR2Client(config: {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
}): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
  })
}

/**
 * Presigns a PUT that pins Content-Type in the signature. Without
 * `signableHeaders`, the AWS presigner leaves content-type unsigned so a
 * client can upload `text/html` under an image key.
 */
export async function presignPutObjectUrl(
  client: S3Client,
  params: {
    bucket: string
    key: string
    contentType: string
    contentLength: number
    expiresIn: number
  }
): Promise<string> {
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength
    }),
    {
      expiresIn: params.expiresIn,
      signableHeaders: new Set(['content-type'])
    }
  )
}

function getR2Client(): S3Client {
  if (_r2Client) return _r2Client

  if (!isR2Configured()) {
    throw new AppError(AppErrorCode.INTERNAL, 'R2 storage is not configured.')
  }

  _r2Client = createR2Client({
    accountId: env.R2_ACCOUNT_ID!,
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!
  })

  return _r2Client
}

/**
 * Throws unless `key` is scoped to `restaurantId` (`uploads/restaurants/<restaurantId>/...`)
 * and backed by a `file_uploads` row uploaded for that same restaurant.
 *
 * Call this on any R2 key sourced from user input (`logoUrl`, `imageUrl`,
 * `imageUrls`) before it is persisted, confirmed, or deleted. A request can
 * then never reference, or delete, another tenant's object.
 */
export async function assertOwnedR2Key(
  key: string,
  restaurantId: string
): Promise<void> {
  if (!key.startsWith(`uploads/restaurants/${restaurantId}/`)) {
    throw new AppError(
      AppErrorCode.FORBIDDEN,
      'You do not have permission to use this file.'
    )
  }

  const exists = await db.query.fileUploadsTable.findFirst({
    where: and(
      eq(fileUploadsTable.key, key),
      eq(fileUploadsTable.restaurantId, restaurantId)
    ),
    columns: { id: true }
  })

  if (!exists) {
    throw new AppError(
      AppErrorCode.FORBIDDEN,
      'You do not have permission to use this file.'
    )
  }
}

/**
 * Deletes a file from R2 and removes its tracking record from the DB.
 *
 * Trusted-caller primitive with no ownership check, used by
 * {@link confirmUpload}'s old-key cleanup (which validates the key itself)
 * and by the `cleanup-temp-uploads` script. Callers handling a key sourced
 * from user input must validate it with {@link assertOwnedR2Key} first.
 *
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
 * Deletes a file a caller is clearing/replacing (e.g. removing a logo without
 * uploading a new one), after verifying `key` is owned by `restaurantId`.
 *
 * @throws If `key` isn't owned by `restaurantId`, or if the R2 delete request fails.
 */
export async function deleteOwnedFile(
  key: string,
  restaurantId: string
): Promise<void> {
  await assertOwnedR2Key(key, restaurantId)
  await deleteFile(key)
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
  mimeType: R2UploadMimeType
  size: number
  uploadedBy: string
  restaurantId: string
}): Promise<{
  uploadUrl: string
  key: string
}> {
  const ext = R2_UPLOAD_EXTENSION_BY_MIME_TYPE[params.mimeType]
  const folder = `uploads/restaurants/${params.restaurantId}`

  const fileId = createId()
  const key = `${folder}/${fileId}.${ext}`

  const uploadUrl = await presignPutObjectUrl(getR2Client(), {
    bucket: env.R2_BUCKET_NAME!,
    key,
    contentType: params.mimeType,
    contentLength: params.size,
    expiresIn: PRESIGNED_URL_TTL_SECONDS
  })

  await db.insert(fileUploadsTable).values({
    id: `file_upload_${fileId}`,
    key,
    originalName: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    isTemp: true,
    uploadedBy: params.uploadedBy,
    restaurantId: params.restaurantId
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
 * `newKey` must be owned by `restaurantId` ({@link assertOwnedR2Key}); this
 * throws (and should not be swallowed) so a request can never mark another
 * tenant's upload as confirmed. Old-file deletion is best-effort and skipped
 * entirely if `oldKey` isn't owned by `restaurantId` (e.g. stale data from
 * before this check existed). A failure here does not throw and cannot
 * block the save.
 *
 * @param newKey - R2 object key of the newly uploaded file (stored in the resource field).
 * @param restaurantId - Restaurant the caller is saving to; both keys must belong to it.
 * @param oldKey - R2 key of the file being replaced, if any.
 */
export async function confirmUpload(
  newKey: string,
  restaurantId: string,
  oldKey?: string | null
): Promise<void> {
  await assertOwnedR2Key(newKey, restaurantId)

  await db
    .update(fileUploadsTable)
    .set({ isTemp: false })
    .where(eq(fileUploadsTable.key, newKey))

  if (oldKey && isR2Configured()) {
    const ownsOldKey = await assertOwnedR2Key(oldKey, restaurantId)
      .then(() => true)
      .catch(() => false)

    if (ownsOldKey) {
      await deleteFile(oldKey).catch(() => {
        // Non-fatal: old file cleanup failure should not block the save
      })
    }
  }
}

/**
 * Returns true when `value` is an R2 object key
 * (`uploads/restaurants/<restaurantId>/<file>.<ext>`).
 */
export function isR2Key(value: string | null | undefined): value is string {
  return !!value && isR2ObjectKey(value)
}

/**
 * Rejects image values that must not be written to a resource.
 *
 * Format is already constrained by `imageUrlStringValidation`. This check
 * blocks `data:` URLs when R2 is configured so they cannot skip the storage
 * quota. Owned-key checks stay in {@link assertOwnedR2Key}.
 */
export function assertPersistableImageValue(
  value: string | null | undefined
): void {
  if (!value) return
  if (canPersistImageValue(value, isR2Configured())) return
  throw new AppError(
    AppErrorCode.BAD_REQUEST,
    'Upload an image file. Embedded images are not stored.'
  )
}

/**
 * Resolves a stored image value to a renderable URL.
 *
 * Image fields (`logoUrl`, `imageUrl`, etc.) hold one of:
 * - R2 object key (prod) → prepends `R2_PUBLIC_URL`
 * - `data:image/*;base64,...` (dev, no R2 credentials) → returned as-is
 * - `https://` absolute URL (legacy seed) → returned as-is
 * - anything else, including `javascript:` and non-image `data:` → `null`
 */
export function resolveImageUrl(
  value: string | null | undefined
): string | null {
  if (!value) return null
  if (isR2ObjectKey(value)) {
    if (!isR2Configured()) return null
    return `${env.R2_PUBLIC_URL}/${value}`
  }
  if (isDataImageUrl(value)) return value
  if (value.startsWith('https://')) return value
  return null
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
