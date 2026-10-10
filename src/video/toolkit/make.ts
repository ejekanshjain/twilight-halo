#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { Browser, importConfig, sleep } from './browser'
import { Stage } from './stage'
import type {
  Audio,
  Bookend,
  Output,
  Scene,
  Theme,
  VideoConfig,
  Viewport
} from './types'

const USAGE = `Record a product video from a running web app.

  bun make.ts <config> [segment keys...] [--dry]

  <config>        video config, such as tour.config.ts
  segment keys    re-record only these (intro, outro or scene keys), reuse the rest
  --dry           rehearse the scenes without recording; saves one screenshot
                  per segment to the system temp folder

Besides the video, every export writes <name>.script.md next to the config: a
voice-over sheet with time windows, word budgets, and narration.
Recorded clips stay in the system temp folder between runs.`

/** A config with every default filled in. */
type Config = Omit<VideoConfig, 'output' | 'theme' | 'audio'> & {
  viewport: Viewport
  pixelRatio: number
  output: Output
  theme: Theme
  audio: Audio
  hide: string[]
  busy: string
  pace: number
  fadeMs: number
  cardMs: number
  restSeconds: number
  /** The config's folder: relative paths in the config start here. */
  dir: string
}

type Segment =
  | (Bookend & { key: 'intro' | 'outro'; kind: 'card' })
  | (Scene & { kind: 'scene' })

type Marks = { open?: number; close?: number }

/** One spoken line's place in the finished video, in seconds. */
type Spoken = {
  key: string
  narration: string
  file?: string
  at: number
  seconds: number
}

/** One segment's place in the finished video, in seconds. */
type Entry = {
  key: string
  title: string
  start: number
  screenStart: number
  screenEnd: number
  end: number
  lines: Spoken[]
}

const DEFAULTS: Omit<Config, 'baseUrl' | 'scenes' | 'dir'> = {
  viewport: { width: 1440, height: 810 },
  pixelRatio: 2,
  output: {
    dir: 'video',
    name: 'product-tour',
    width: 1920,
    height: 1080,
    formats: ['mp4', 'webm'],
    posterAt: 2.2
  },
  theme: {
    background: '#111827',
    text: '#ffffff',
    accent: '#a3e635',
    font: 'Inter, ui-sans-serif, system-ui, sans-serif',
    colorScheme: 'light',
    captionPosition: 'bottom-left',
    css: ''
  },
  audio: {},
  hide: ['nextjs-portal'],
  busy: '[aria-busy="true"]',
  pace: 0.75,
  fadeMs: 900,
  cardMs: 1000,
  restSeconds: 0
}

/** Speaking rate used for word budgets: about 145 words a minute. */
const WORDS_PER_SECOND = 2.4

// Encoder settings. Lower CRF means higher quality and larger files.
// Screencast frames are full-range JPEGs; convert them to the limited-range
// BT.709 color every web video uses, or some GPU decoders reject the file.
const COLOR_TAGS =
  '-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv'.split(
    ' '
  )
const clipFilter = (o: Output) =>
  `fps=60,scale=${o.width}:${o.height}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p`
const CLIP_FLAGS = [
  '-c:v',
  'libx264',
  '-crf',
  '10',
  '-preset',
  'veryfast',
  ...COLOR_TAGS
]
const FORMATS: Record<string, { video: string; audio: string }> = {
  mp4: {
    video:
      '-c:v libx264 -profile:v high -crf 23 -preset slow -tune stillimage -pix_fmt yuv420p -movflags +faststart',
    audio: '-c:a aac -b:a 160k'
  },
  webm: {
    video:
      '-c:v libvpx-vp9 -crf 44 -b:v 0 -row-mt 1 -deadline good -cpu-used 4 -pix_fmt yuv420p',
    audio: '-c:a libopus -b:a 128k'
  }
}

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  if (r.error)
    throw new Error(`${cmd} is not installed, so the video cannot be built.`)
  if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr.trim()}`)
  return r.stdout
}
// Low priority and two threads keep a fanless laptop from overheating;
// encodes take longer but the rest of the machine stays responsive
const ffmpeg = (args: string[]) =>
  run('nice', [
    '-n',
    '15',
    'ffmpeg',
    '-v',
    'error',
    '-y',
    '-threads',
    '2',
    ...args
  ])
const duration = (file: string) =>
  Number(
    run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file
    ])
  )

/** Merges user config over defaults, one level deep for nested groups. */
function resolveConfig(user: VideoConfig, configPath: string): Config {
  const config: Config = {
    ...DEFAULTS,
    ...user,
    viewport: { ...DEFAULTS.viewport, ...user.viewport },
    output: { ...DEFAULTS.output, ...user.output },
    theme: { ...DEFAULTS.theme, ...user.theme },
    audio: { ...DEFAULTS.audio, ...user.audio },
    dir: path.dirname(configPath)
  }
  if (!config.baseUrl)
    throw new Error(
      'The config needs a baseUrl, such as http://localhost:3000.'
    )
  if (!config.scenes?.length)
    throw new Error('The config needs at least one scene.')
  const keys = new Set(['intro', 'outro'])
  for (const scene of config.scenes ?? []) {
    if (!/^[a-z0-9-]+$/.test(scene.key ?? ''))
      throw new Error(
        `Scene key "${scene.key}" must use lowercase letters, digits and hyphens.`
      )
    if (keys.has(scene.key))
      throw new Error(`The scene key "${scene.key}" is taken.`)
    keys.add(scene.key)
  }
  config.output.dir = path.resolve(config.dir, config.output.dir)
  return config
}

const url = (config: Config, pathname = '/') =>
  new URL(pathname, config.baseUrl).href
const fromConfig = (config: Config, file?: string) =>
  file ? path.resolve(config.dir, file) : undefined

/** The intro, scenes and outro in order, as segments with a shared shape. */
function segments(config: Config): Segment[] {
  return [
    ...(config.intro
      ? [{ ...config.intro, key: 'intro', kind: 'card' } as const]
      : []),
    ...config.scenes.map(s => ({ ...s, kind: 'scene' }) as const),
    ...(config.outro
      ? [{ ...config.outro, key: 'outro', kind: 'card' } as const]
      : [])
  ]
}

/**
 * A segment's narration as lines. A scene with `lines` starts each one with
 * `s.say(key)`; a segment with a single `voiceover` speaks once its screen shows.
 */
function linesOf(config: Config, segment: Segment) {
  const lines =
    segment.kind === 'scene' && segment.lines
      ? segment.lines
      : segment.narration || segment.voiceover
        ? [
            {
              key: segment.key,
              narration: segment.narration ?? '',
              voiceover: segment.voiceover
            }
          ]
        : []
  return lines.map(line => {
    const file = fromConfig(config, line.voiceover)
    if (file && !existsSync(file))
      throw new Error(`Voice-over file ${file} does not exist.`)
    return { ...line, file, seconds: file ? duration(file) : 0 }
  })
}

/** Seconds a segment must stay up so its single voice-over finishes, if it has one. */
function holdSeconds(config: Config, segment: Segment) {
  const cued = segment.kind === 'scene' && segment.lines
  const audio = cued
    ? 0
    : Math.max(0, ...linesOf(config, segment).map(l => l.seconds + 0.6))
  return Math.max(segment.minSeconds ?? 0, audio)
}

/**
 * Normalizes a recorded clip to the output size and draws its fades: in
 * where the curtain opened, out so the screen is dark where it closed.
 * Without a fade in, the clip starts on the opened screen instead.
 */
function encodeClip(
  config: Config,
  dir: string,
  marks: Marks | null,
  file: string,
  limitSeconds?: number,
  fades: { in: boolean; out: boolean } = { in: true, out: true }
) {
  const base = clipFilter(config.output)
  const color = `0x${config.theme.background.replace('#', '')}`
  const d = config.fadeMs / 1000
  let graph = `[0:v]${base}[v]`
  if (marks?.open !== undefined && !fades.in) {
    const end =
      marks.close !== undefined ? `:end=${marks.close.toFixed(3)}` : ''
    // The first frames after the curtain opens can still show it
    graph = `[0:v]${base},trim=start=${(marks.open + 0.05).toFixed(3)}${end},setpts=PTS-STARTPTS[v]`
  } else if (marks?.open !== undefined) {
    const out =
      marks.close !== undefined && fades.out
        ? `,fade=t=out:st=${Math.max(0, marks.close - marks.open - d).toFixed(3)}:d=${d}:color=${color}`
        : ''
    graph = [
      `[0:v]${base},split=2[a][b]`,
      `[a]trim=end=${marks.open.toFixed(3)},setpts=PTS-STARTPTS[card]`,
      `[b]trim=start=${marks.open.toFixed(3)},setpts=PTS-STARTPTS,fade=t=in:st=0:d=${d}:color=${color}${out}[screen]`,
      '[card][screen]concat=n=2:v=1:a=0[v]'
    ].join(';')
  }
  ffmpeg([
    ...['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt')],
    ...['-filter_complex', graph, '-map', '[v]'],
    ...(limitSeconds ? ['-t', String(limitSeconds)] : []),
    ...CLIP_FLAGS,
    file
  ])
}

async function openStage(config: Config, workDir: string, dry = false) {
  const page = await Browser.launch({
    viewport: config.viewport,
    pixelRatio: config.pixelRatio,
    profileDir: path.join(workDir, 'profile')
  })
  await page.colorScheme(config.theme.colorScheme)
  const stage = new Stage(page, {
    theme: config.theme,
    hide: config.hide,
    pace: config.pace,
    pixelRatio: config.pixelRatio,
    viewport: config.viewport,
    dry
  })
  if (config.signIn) await config.signIn({ page, baseUrl: config.baseUrl })
  return { page, stage }
}

async function recordTour(
  config: Config,
  keys: string[],
  workDir: string,
  dry: boolean
) {
  const { page, stage } = await openStage(config, workDir, dry)
  const goto = async (pathname?: string) => {
    await page.goto(url(config, pathname), { busy: config.busy })
    if (config.prepare) await config.prepare(page)
  }
  let first = true
  try {
    for (const segment of segments(config).filter(s => keys.includes(s.key))) {
      // A pause between segments lets the machine cool down
      if (!first && !dry) await sleep(config.restSeconds * 1000)
      first = false
      const dir = path.join(workDir, 'clips', segment.key)
      const hold = holdSeconds(config, segment) * 1000
      if (segment.kind === 'card') {
        await goto(segment.path)
        await stage.inject({ cursor: false })
        await stage.record(dir)
        await stage.curtain(false, segment, 300)
        const shown = Date.now()
        await stage.curtainText(
          true,
          segment.holdMs ?? (segment.key === 'intro' ? 2800 : 3400)
        )
        await sleep(hold - (Date.now() - shown))
        if (segment.key === 'intro') await stage.curtainText(false, 500)
      } else {
        await goto(segment.path)
        if (segment.setup) await segment.setup(page)
        await stage.inject({ cursor: segment.cursor !== false })
        stage.lines = Object.fromEntries(
          linesOf(config, segment).map(l => [l.key, l.seconds])
        )
        await stage.record(dir)
        if (segment.card) {
          await stage.curtain(false, segment.card, 250)
          await stage.curtainText(true, config.cardMs)
          await stage.curtainText(false, 350)
        } else {
          // No card: start on the background color and fade straight in
          await stage.curtain(false, { title: '' }, 250)
        }
        // The export fades in over this wait and out over the one after the
        // caption hides, so keep both still
        const opened = Date.now()
        await stage.curtain(true, undefined, config.fadeMs)
        if (segment.caption)
          await stage.caption({ ...segment.card, subtitle: segment.caption })
        await segment.act(stage, page).catch(async (error: Error) => {
          // A rehearsal shows where a scene stopped
          if (dry)
            console.log(
              `  stopped here: ${await stage.screenshot(`${segment.key}-error`)}`
            )
          throw error
        })
        // Hold the last frame until every line or the minimum time is done
        await stage.said(undefined, 500)
        await sleep(hold - (Date.now() - opened) - config.fadeMs)
        if (dry) console.log(`  ${await stage.screenshot(segment.key)}`)
        await stage.caption(null)
        await sleep(segment.fadeOut === false ? 0 : config.fadeMs)
        await stage.curtain(false, { title: '' }, 150)
      }
      const { seconds, marks, cues } = await stage.stop()
      if (dry) {
        console.log(`Rehearsed ${segment.key}: ${seconds.toFixed(1)}s`)
        continue
      }
      const file = path.join(workDir, 'encoded', `${segment.key}.mp4`)
      const fades =
        segment.kind === 'scene'
          ? { in: segment.fadeIn !== false, out: segment.fadeOut !== false }
          : { in: true, out: true }
      encodeClip(config, dir, marks, file, undefined, fades)
      const length = duration(file)
      // A clip without a fade in starts where the curtain opened
      const shift = fades.in ? 0 : (marks.open ?? 0) + 0.05
      // Where the screen shows and each line starts, in seconds of this clip
      writeFileSync(
        file.replace(/\.mp4$/, '.json'),
        JSON.stringify({
          seconds: length,
          screenStart: (marks.open ?? 0) - shift,
          screenEnd: marks.close === undefined ? length : marks.close - shift,
          cues: Object.fromEntries(
            Object.entries(cues).map(([k, t]) => [k, t - shift])
          )
        })
      )
      console.log(`Recorded ${segment.key}: ${seconds.toFixed(1)}s`)
    }
  } finally {
    await page.close()
  }
}

const words = (text?: string) =>
  (text ?? '').trim().split(/\s+/).filter(Boolean).length

/** When every segment and every line starts and ends in the finished video. */
function buildTimeline(config: Config, workDir: string): Entry[] {
  let at = 0
  return segments(config).map(segment => {
    const metaFile = path.join(workDir, 'encoded', `${segment.key}.json`)
    if (!existsSync(metaFile))
      throw new Error(
        `No recording for ${segment.key}. Record every segment by running without segment keys.`
      )
    const meta = JSON.parse(readFileSync(metaFile, 'utf8'))
    const card = segment.kind === 'card'
    const screenStart = at + (card ? 0 : meta.screenStart)
    const screenEnd = at + (card ? meta.seconds : meta.screenEnd)
    // Uncued narration starts once the screen shows, or with the card on cards
    const speakFrom = card ? at + 0.4 : screenStart + 0.3
    const lines = linesOf(config, segment).map(line => {
      const cue = meta.cues?.[line.key]
      if (segment.kind === 'scene' && segment.lines && cue === undefined)
        throw new Error(
          `Scene ${segment.key} never started its line "${line.key}" with s.say(). Record it again.`
        )
      return {
        key: line.key,
        narration: line.narration,
        file: line.file,
        at: cue === undefined ? speakFrom : at + cue,
        seconds: line.seconds || words(line.narration) / WORDS_PER_SECOND
      }
    })
    const entry: Entry = {
      key: segment.key,
      title: (card ? segment.title : segment.card?.title) ?? '',
      start: at,
      screenStart,
      screenEnd,
      end: at + meta.seconds,
      lines
    }
    at = entry.end
    return entry
  })
}

const clock = (s: number) => {
  const ms = Math.round(s * 1000)
  const h = String(Math.floor(ms / 3_600_000)).padStart(2, '0')
  const m = String(Math.floor(ms / 60_000) % 60).padStart(2, '0')
  const sec = String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  return `${h}:${m}:${sec}.${String(ms % 1000).padStart(3, '0')}`
}

/** A voice-over sheet: each segment's window and each line's timing. */
function writeScript(config: Config, timeline: Entry[], total: number) {
  const rows = timeline.map(t => {
    const lines = t.lines.flatMap(l => {
      const overrun = l.at + l.seconds - t.screenEnd
      const status = !l.file
        ? `no audio yet, about ${l.seconds.toFixed(1)}s at ${Math.round(WORDS_PER_SECOND * 60)} words a minute`
        : overrun > 0
          ? `runs ${overrun.toFixed(1)}s past the screen: start it earlier or hold longer`
          : 'fits'
      return [
        `- ${l.key}: ${clock(l.at)} to ${clock(l.at + l.seconds)}, ${status}`,
        `  > ${l.narration}`
      ]
    })
    return [
      `## ${t.key}${t.title ? `: ${t.title}` : ''}`,
      '',
      `- Segment: ${clock(t.start)} to ${clock(t.end)}`,
      ...(lines.length ? lines : ['- No narration']),
      ''
    ].join('\n')
  })
  const file = path.join(config.dir, `${config.output.name}.script.md`)
  writeFileSync(
    file,
    [
      `# Voice-Over Script: ${config.output.name}`,
      '',
      `Total length ${clock(total)}.`,
      'Generated by make.ts: edit narration in the config, not here.',
      '',
      ...rows
    ].join('\n')
  )
  return file
}

/** WebVTT captions for the narration, one cue per sentence. */
function writeCaptions(config: Config, timeline: Entry[]) {
  const cues: string[] = []
  for (const line of timeline.flatMap(t => t.lines).filter(l => l.narration)) {
    const sentences = (
      line.narration.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [
        line.narration
      ]
    ).map(s => s.trim())
    const chars = sentences.reduce((sum, s) => sum + s.length, 0)
    let from = line.at
    for (const sentence of sentences) {
      const to = from + (line.seconds * sentence.length) / chars
      cues.push(`${clock(from)} --> ${clock(to)}\n${sentence}`)
      from = to
    }
  }
  if (!cues.length) return null
  const file = path.join(config.output.dir, `${config.output.name}.vtt`)
  writeFileSync(file, `WEBVTT\n\n${cues.join('\n\n')}\n`)
  console.log(file)
  return file
}

/**
 * Mixes the soundtrack: each segment's voice-over at its speaking time, an
 * optional single voice-over file, and optional looped background music.
 * Returns null when the video has no audio.
 */
function mixAudio(
  config: Config,
  timeline: Entry[],
  total: number,
  workDir: string
) {
  const voices = timeline.flatMap(t =>
    t.lines.flatMap(l => (l.file ? [{ file: l.file, at: l.at }] : []))
  )
  const single = fromConfig(config, config.audio.voiceover)
  if (single) voices.push({ file: single, at: config.audio.voiceoverAt ?? 0 })
  const music = fromConfig(config, config.audio.music)
  if (!voices.length && !music) return null
  for (const f of [...voices.map(v => v.file), ...(music ? [music] : [])])
    if (!existsSync(f)) throw new Error(`Audio file ${f} does not exist.`)

  const inputs = [
    '-f',
    'lavfi',
    '-t',
    total.toFixed(3),
    '-i',
    'anullsrc=r=48000:cl=stereo'
  ]
  const chains: string[] = []
  const labels = ['[0]']
  voices.forEach((v, i) => {
    inputs.push('-i', v.file)
    const ms = Math.round(v.at * 1000)
    chains.push(
      `[${i + 1}]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`
    )
    labels.push(`[v${i}]`)
  })
  const voice = labels.slice(1)
  if (music) {
    inputs.push('-stream_loop', '-1', '-i', music)
    const volume = config.audio.musicVolume ?? (voices.length ? 0.15 : 0.35)
    const fadeAt = Math.max(0, total - 2.5).toFixed(3)
    chains.push(
      `[${voices.length + 1}]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${total.toFixed(3)},volume=${volume},afade=t=in:d=1.5,afade=t=out:st=${fadeAt}:d=2.5[m]`
    )
    if (voice.length) {
      // The voice track ducks the music: it plays at its set volume between
      // lines and drops by about 10 dB while the narrator speaks
      chains.push(
        `${voice.join('')}amix=inputs=${voice.length}:normalize=0,asplit=2[vox][key]`,
        '[m][key]sidechaincompress=threshold=0.012:ratio=7:attack=50:release=650[md]'
      )
      labels.splice(1, labels.length - 1, '[vox]', '[md]')
    } else labels.push('[m]')
  }
  // Loudness normalized to -16 LUFS, the usual level for web video
  chains.push(
    `${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,atrim=0:${total.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`
  )
  const file = path.join(workDir, 'mix.wav')
  ffmpeg([...inputs, '-filter_complex', chains.join(';'), '-map', '[a]', file])
  return file
}

/**
 * Writes one output under a temporary name, then swaps it in, so a page that
 * is open during an export never loads a half-written video.
 */
function writeOutput(file: string, args: string[]) {
  const partial = path.join(
    path.dirname(file),
    `.partial-${path.basename(file)}`
  )
  ffmpeg([...args, partial])
  renameSync(partial, file)
  console.log(`${file}  ${(statSync(file).size / 1e6).toFixed(1)} MB`)
}

function exportFiles(
  config: Config,
  master: string,
  name: string,
  audio: string | null
) {
  mkdirSync(config.output.dir, { recursive: true })
  const base = path.join(config.output.dir, name)
  for (const format of config.output.formats) {
    const flags = FORMATS[format]
    if (!flags)
      throw new Error(`Unknown output format "${format}". Use mp4 or webm.`)
    writeOutput(`${base}.${format}`, [
      '-i',
      master,
      ...(audio
        ? [
            '-i',
            audio,
            '-map',
            '0:v',
            '-map',
            '1:a',
            ...flags.audio.split(' '),
            '-shortest'
          ]
        : ['-an']),
      ...flags.video.split(' '),
      ...COLOR_TAGS
    ])
  }
  const posterAt = Math.min(config.output.posterAt, duration(master) / 2)
  writeOutput(`${base}-poster.jpg`, [
    ...['-ss', posterAt.toFixed(3), '-i', master],
    ...['-frames:v', '1', '-q:v', '3']
  ])
  return `${base}.${config.output.formats[0]}`
}

function exportTour(config: Config, workDir: string) {
  const timeline = buildTimeline(config, workDir)
  // Relative to the list's folder, so quotes or spaces in the temp path can't break it
  const list = path.join(workDir, 'order.txt')
  writeFileSync(
    list,
    timeline.map(t => `file 'encoded/${t.key}.mp4'`).join('\n')
  )
  const master = path.join(workDir, 'tour-master.mp4')
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', master])
  const total = duration(master)
  const script = writeScript(config, timeline, total)
  mkdirSync(config.output.dir, { recursive: true })
  writeCaptions(config, timeline)
  const audio = mixAudio(config, timeline, total, workDir)
  const file = exportFiles(config, master, config.output.name, audio)
  console.log(`\nVoice-over sheet: ${script}`)
  return file
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
}

/** Serves the config's `serve.dir` and `serve.routes` on localhost until closed. */
async function serveStudio(config: Config) {
  const serve = config.serve
  if (!serve) return null
  const root = path.resolve(config.dir, serve.dir)
  const server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(
      new URL(req.url ?? '/', 'http://localhost').pathname
    )
    try {
      const route = serve.routes?.[pathname]
      const file = path.join(root, pathname === '/' ? 'index.html' : pathname)
      if (!route && (!file.startsWith(root + path.sep) || !existsSync(file))) {
        res.writeHead(404).end()
        return
      }
      const body = route ? await route() : readFileSync(file)
      res
        .writeHead(200, {
          'content-type':
            TYPES[path.extname(pathname)] ?? 'text/html; charset=utf-8'
        })
        .end(body)
    } catch (error) {
      res.writeHead(500).end(String(error))
    }
  })
  await new Promise<void>(resolve =>
    server.listen(serve.port, '127.0.0.1', resolve)
  )
  return server
}

async function main() {
  const args = process.argv.slice(2)
  if (!args.length || args.includes('--help')) {
    console.log(USAGE)
    process.exit(args.length ? 0 : 1)
  }
  const dry = args.includes('--dry')
  const [configArg, ...keys] = args.filter(a => !a.startsWith('--'))
  if (!configArg) throw new Error(USAGE)
  const { configPath, config: user } = await importConfig(configArg)
  const config = resolveConfig(user, configPath)

  const hash = createHash('sha1').update(configPath).digest('hex').slice(0, 8)
  const workDir = path.join(
    os.tmpdir(),
    'product-video',
    `${path.basename(config.dir)}-${hash}`
  )
  mkdirSync(path.join(workDir, 'encoded'), { recursive: true })

  const order = segments(config).map(s => s.key)
  const unknown = keys.filter(k => !order.includes(k))
  if (unknown.length)
    throw new Error(
      `Unknown segments: ${unknown.join(', ')}. Use: ${order.join(', ')}.`
    )
  const studio = await serveStudio(config)
  try {
    const alive = await fetch(config.baseUrl).then(
      r => r.status < 500,
      () => false
    )
    if (!alive)
      throw new Error(
        `Nothing answers at ${config.baseUrl}. Start the app first.`
      )
    await recordTour(config, keys.length ? keys : order, workDir, dry)
  } finally {
    studio?.close()
  }
  if (dry) return
  const file = exportTour(config, workDir)
  console.log(
    `Check it: bun ${path.join(import.meta.dirname, 'check.ts')} ${file}`
  )
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
)
