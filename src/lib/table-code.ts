/**
 * Table menu link codes. Dependency-free, so the schema, server actions, and
 * client bundles can all import it.
 */
import { TABLE_CODE_ALPHABET, TABLE_CODE_LENGTH } from './constants'

// Bytes at or above this limit are skipped, so every character is equally likely
const BYTE_LIMIT = 256 - (256 % TABLE_CODE_ALPHABET.length)

/** A random code for a table's menu link, such as `k7p2xq9m4tz8`. */
export function generateTableCode() {
  let code = ''
  while (code.length < TABLE_CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < BYTE_LIMIT && code.length < TABLE_CODE_LENGTH) {
        code += TABLE_CODE_ALPHABET[byte % TABLE_CODE_ALPHABET.length]
      }
    }
  }
  return code
}

/** The guest menu path for one table. */
export function tableMenuPath(restaurantSlug: string, tableCode: string) {
  return `/m/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(tableCode)}`
}
