import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherGCMTypes
} from 'crypto'
import { env } from '~/env'

const ALGORITHM: CipherGCMTypes = 'aes-256-gcm'

function getKey(): Buffer {
  return Buffer.from(env.PAYMENT_GATEWAY_ENCRYPTION_KEY, 'hex')
}

export function encryptGatewaySecret(plaintext: string): string {
  const key = getKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final()
  ])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

export function decryptGatewaySecret(ciphertext: string): string {
  const [ivHex, authTagHex, dataHex] = ciphertext.split(':')
  const key = getKey()
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error('Invalid ciphertext format for payment gateway secret.')
  }
  const iv = Buffer.from(ivHex, 'hex')
  const authTag = Buffer.from(authTagHex, 'hex')
  const data = Buffer.from(dataHex, 'hex')
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(authTag)
  return decipher.update(data).toString('utf8') + decipher.final('utf8')
}
