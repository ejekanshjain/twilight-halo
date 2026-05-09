import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'

function getKeyLength(algorithm: string) {
  if (algorithm.includes('256')) return 32
  if (algorithm.includes('192')) return 24
  if (algorithm.includes('128')) return 16

  throw new Error(`Unsupported algorithm: ${algorithm}`)
}

const keyLength = getKeyLength(ALGORITHM)

const key = crypto.randomBytes(keyLength)

console.log('Algorithm:', ALGORITHM)
console.log('Key (hex):')
console.log(key.toString('hex'))
