import type { LucideIcon } from 'lucide-react'
import Image from 'next/image'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'

const siteHost = new URL(siteConfig.url).host

/**
 * One A4 page of the product guide. Prints edge to edge, one sheet per
 * page; on screen the sheets stack with a gap like a document preview.
 */
export function Sheet({
  page,
  section,
  className,
  children
}: {
  page: number
  section: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-background text-foreground relative flex h-[297mm] w-[210mm] break-after-page flex-col overflow-hidden px-[16mm] pt-[13mm] pb-[11mm] shadow-xl last:break-after-auto print:shadow-none">
      <header className="text-muted-foreground flex items-center justify-between text-[11px] font-semibold tracking-wide uppercase">
        <span className="flex items-center gap-2">
          <Image src={siteConfig.logo} alt="" width={22} height={22} />
          <span className="text-foreground tracking-normal normal-case">
            {siteConfig.name}
          </span>
        </span>
        <span>{section}</span>
      </header>
      <div className={cn('mt-[9mm] flex flex-1 flex-col', className)}>
        {children}
      </div>
      <footer className="text-muted-foreground border-border flex items-center justify-between border-t pt-[4mm] text-[10px] font-medium">
        <a href={siteConfig.url}>{siteHost}</a>
        <span>{page}</span>
      </footer>
    </section>
  )
}

/** Section opener: an accent eyebrow, a large title, and a lead paragraph. */
export function SheetTitle({
  eyebrow,
  title,
  lead
}: {
  eyebrow: string
  title: string
  lead: string
}) {
  return (
    <div>
      <p className="text-primary text-[11px] font-bold tracking-[0.14em] uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-[30px] leading-[1.1] font-bold tracking-tight text-balance">
        {title}
      </h2>
      <p className="text-muted-foreground mt-3 max-w-[150mm] text-[13.5px] leading-relaxed">
        {lead}
      </p>
    </div>
  )
}

/**
 * Product screenshot from `public/product-guide`. Served unoptimized so the
 * PDF embeds the original JPEG instead of a resized copy.
 */
export function Shot({
  src,
  alt,
  width,
  height,
  className
}: {
  src: string
  alt: string
  width: number
  height: number
  className?: string
}) {
  return (
    <Image
      src={`/product-guide/${src}`}
      alt={alt}
      width={width}
      height={height}
      unoptimized
      loading="eager"
      className={cn(
        'h-auto w-full rounded-xl shadow-md ring-1 ring-black/10',
        className
      )}
    />
  )
}

/** Icon, title, and one or two sentences about a capability. */
export function Feature({
  icon: Icon,
  title,
  children
}: {
  icon: LucideIcon
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="flex gap-3">
      <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div>
        <h3 className="text-[13.5px] font-bold tracking-tight">{title}</h3>
        <p className="text-muted-foreground mt-0.5 text-[12px] leading-relaxed">
          {children}
        </p>
      </div>
    </div>
  )
}
