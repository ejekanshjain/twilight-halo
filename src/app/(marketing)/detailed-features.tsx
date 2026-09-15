'use client'

import {
  BadgePercent,
  Building2,
  QrCode,
  RadioTower,
  ReceiptText,
  type LucideIcon
} from 'lucide-react'
import { motion, type Variants } from 'motion/react'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'
import {
  marketingDelay,
  marketingDuration,
  marketingEase,
  marketingInView
} from './motion'
import { PhoneNotch } from './phone-notch'
import { SectionHeader } from './section-header'

type FeatureItem = (typeof siteConfig.features)[number]

const gridContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: marketingDelay.start,
      staggerChildren: marketingDelay.stagger
    }
  }
}

const columnVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: marketingDelay.stagger }
  }
}

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: marketingDuration.base, ease: marketingEase }
  }
}

const phoneCardVariants: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: marketingDuration.slow, ease: marketingEase }
  }
}

const successVariants: Variants = {
  hidden: { scale: 0.8, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: { delay: 0.55, duration: 0.9, type: 'spring' }
  }
}

const checkPathVariants: Variants = {
  hidden: { pathLength: 0 },
  visible: {
    pathLength: 1,
    transition: { duration: marketingDuration.base, delay: 0.85 }
  }
}

function FeatureCard({
  item,
  icon: Icon,
  iconToneClassName,
  iconClassName,
  glow = false
}: {
  item: FeatureItem
  icon: LucideIcon
  iconToneClassName: string
  iconClassName: string
  glow?: boolean
}) {
  return (
    <motion.article variants={cardVariants}>
      <div className="group bg-muted/50 dark:bg-card/40 rounded-[2.5rem] p-8 transition-[translate,box-shadow] duration-500 hover:-translate-y-1 hover:shadow-xl">
        <div
          className={cn(
            'relative mb-6 flex size-16 items-center justify-center rounded-2xl transition-transform duration-500',
            iconToneClassName,
            iconClassName
          )}
        >
          {glow ? (
            <div
              className="bg-success/5 absolute inset-0 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          ) : null}
          <Icon
            className={cn('size-7 stroke-[1.75]', glow && 'relative')}
            aria-hidden="true"
          />
        </div>
        <h3 className="text-foreground mb-3 text-[18px] font-bold tracking-tight">
          {item.title}
        </h3>
        <p className="text-muted-foreground text-[13px] leading-relaxed font-medium">
          {item.description}
        </p>
      </div>
    </motion.article>
  )
}

export function DetailedFeatures() {
  const copy = siteConfig.marketing.features
  const items = siteConfig.features

  return (
    <section
      id="features"
      className="bg-background scroll-mt-(--marketing-header-height) overflow-x-hidden py-16"
    >
      <div className="container mx-auto max-w-6xl px-6 md:px-12">
        <SectionHeader
          title={copy.title}
          highlight={copy.highlight}
          accentColor="green"
        />

        <motion.div
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
          initial="hidden"
          whileInView="visible"
          viewport={marketingInView}
          variants={gridContainerVariants}
        >
          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            {items[0] && (
              <FeatureCard
                item={items[0]}
                icon={Building2}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
            {items[1] && (
              <FeatureCard
                item={items[1]}
                icon={QrCode}
                iconToneClassName="bg-success/10 text-success"
                iconClassName="group-hover:rotate-6"
              />
            )}
          </motion.div>

          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            <motion.div
              variants={phoneCardVariants}
              aria-hidden="true"
              className="group bg-muted/50 dark:bg-card/40 relative flex aspect-4/5 items-start justify-center overflow-hidden rounded-[2.5rem]"
            >
              <div className="border-foreground bg-background dark:border-border dark:bg-card relative mt-12 flex aspect-9/18.5 w-4/5 flex-col overflow-hidden rounded-[2.5rem] border-6 shadow-2xl transition-[translate,scale] duration-700 group-hover:-translate-y-4 group-hover:scale-102">
                <PhoneNotch />
                <div className="flex h-8 w-full items-center justify-between px-6 pt-4">
                  <div className="text-foreground text-[10px] font-bold">
                    {copy.phone.time}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="bg-border h-1.5 w-1.5 rounded-full" />
                    <div className="bg-border h-2 w-3.5 rounded-sm" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col px-3.5 pt-3 pb-4">
                  <p className="text-muted-foreground text-center text-[10px] font-semibold tracking-wide uppercase">
                    {copy.phone.restaurantName}
                  </p>

                  <motion.div
                    variants={successVariants}
                    className="relative mx-auto mt-3"
                  >
                    <div className="bg-success/25 absolute inset-0 rounded-full blur-2xl" />
                    <svg
                      width="48"
                      height="48"
                      viewBox="0 0 48 48"
                      fill="none"
                      className="text-success relative"
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r="22"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        className="opacity-10"
                      />
                      <motion.path
                        variants={checkPathVariants}
                        d="M14 24L21 31L34 18"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </motion.div>

                  <div className="mt-2 text-center">
                    <p className="text-foreground text-[15px] font-bold tracking-tight">
                      {copy.phone.statusTitle}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-[11px] font-medium">
                      {copy.phone.statusDescription}
                    </p>
                  </div>

                  <div className="bg-muted/70 dark:bg-muted/40 mt-4 flex flex-1 flex-col rounded-2xl px-3 py-3">
                    <div className="text-muted-foreground flex items-center justify-between text-[10px] font-semibold tracking-wide uppercase">
                      <span>
                        {copy.phone.orderLabel} {copy.phone.orderNumber}
                      </span>
                      <span>
                        {copy.phone.tableLabel} {copy.phone.tableName}
                      </span>
                    </div>

                    <ul className="mt-3 flex flex-col gap-2.5">
                      {copy.phone.items.map(item => (
                        <li
                          key={item.name}
                          className="flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 text-left">
                            <p className="text-foreground truncate text-[11px] font-semibold">
                              {item.name}
                            </p>
                            <p className="text-muted-foreground text-[10px] font-medium">
                              {item.detail}
                            </p>
                          </div>
                          <p className="text-foreground shrink-0 text-[11px] font-semibold">
                            {item.price}
                          </p>
                        </li>
                      ))}
                    </ul>

                    <div className="border-border/70 mt-auto flex items-center justify-between border-t pt-2.5">
                      <span className="text-muted-foreground text-[11px] font-semibold">
                        {copy.phone.totalLabel}
                      </span>
                      <span className="text-foreground text-[12px] font-bold">
                        {copy.phone.total}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-primary/5 absolute top-0 right-0 -z-10 h-64 w-64 rounded-full blur-[100px]" />
              <div className="bg-success/5 absolute bottom-0 left-0 -z-10 h-64 w-64 rounded-full blur-[100px]" />
            </motion.div>

            {items[2] && (
              <FeatureCard
                item={items[2]}
                icon={RadioTower}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
          </motion.div>

          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            {items[3] && (
              <FeatureCard
                item={items[3]}
                icon={BadgePercent}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:-rotate-6"
              />
            )}
            {items[4] && (
              <FeatureCard
                item={items[4]}
                icon={ReceiptText}
                iconToneClassName="bg-success/10 text-success"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
