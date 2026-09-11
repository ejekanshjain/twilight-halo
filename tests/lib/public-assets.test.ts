import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dir, '../..')
const PUBLIC_DIR = path.join(ROOT, 'public')
const SRC_DIR = path.join(ROOT, 'src')

/** Files in `public/` with no path reference under `src/`. */
const UNUSED_PUBLIC_FILES = ['placeholder.svg']

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx|js|jsx|md|mdx|css|json)$/.test(name)) out.push(full)
  }
  return out
}

describe('public assets', () => {
  const publicFiles = readdirSync(PUBLIC_DIR).filter(
    name => !name.startsWith('.')
  )
  const sources = walk(SRC_DIR)
    .map(file => readFileSync(file, 'utf8'))
    .join('\n')

  test('every public file is referenced from src, except known unused ones', () => {
    const unused = publicFiles.filter(name => {
      const asPath = `/${name}`
      return !sources.includes(asPath) && !sources.includes(name)
    })
    expect(unused.sort()).toEqual([...UNUSED_PUBLIC_FILES].sort())
  })
})
