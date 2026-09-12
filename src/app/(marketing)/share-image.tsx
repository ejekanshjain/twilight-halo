/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { siteConfig } from '~/lib/siteConfig'
import { LIGHT_DEFAULTS } from '~/lib/theme'

export const shareImageAlt = `${siteConfig.name}: ${siteConfig.tagline}`

export const shareImageSize = {
  width: 1200,
  height: 630
}

export const shareImageContentType = 'image/png'

/** Branded 1200×630 image for Open Graph and Twitter cards. */
export async function generateShareImage() {
  const logoData = await readFile(join(process.cwd(), 'public/logo-email.png'))
  const logoSrc = `data:image/png;base64,${logoData.toString('base64')}`

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '72px 80px',
        background: LIGHT_DEFAULTS.background,
        color: LIGHT_DEFAULTS.foreground
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: 420,
          height: 420,
          borderRadius: '50%',
          background: LIGHT_DEFAULTS.primary,
          opacity: 0.12
        }}
      />
      <img
        src={logoSrc}
        width={128}
        height={128}
        alt=""
        style={{ marginBottom: 40 }}
      />
      <div
        style={{
          display: 'flex',
          fontSize: 72,
          fontWeight: 700,
          letterSpacing: '-0.04em',
          lineHeight: 1.05
        }}
      >
        {siteConfig.name}
      </div>
      <div
        style={{
          display: 'flex',
          marginTop: 20,
          fontSize: 36,
          fontWeight: 600,
          color: LIGHT_DEFAULTS.primary,
          letterSpacing: '-0.02em'
        }}
      >
        {siteConfig.tagline}
      </div>
      <div
        style={{
          display: 'flex',
          marginTop: 28,
          maxWidth: 820,
          fontSize: 28,
          lineHeight: 1.35,
          color: LIGHT_DEFAULTS['muted-foreground']
        }}
      >
        {siteConfig.marketing.hero.description}
      </div>
    </div>,
    {
      ...shareImageSize
    }
  )
}
