'use client'

import { motion, useInView } from 'motion/react'
import { Fragment, type ReactNode, useRef } from 'react'
import { cn } from '~/lib/cn'
import { marketingInView, marketingReveal } from './motion'

type TitlePart = {
  text: string
  type?: 'default' | 'highlight' | 'accent' | 'muted' | 'muted-italic'
  br?: boolean
}

interface SectionHeaderProps {
  title: string | TitlePart[]
  highlight?: string
  description?: string
  badge?: string
  alignment?: 'left' | 'center'
  accentColor?: 'orange' | 'green'
  className?: string
  titleClassName?: string
  headingLevel?: 1 | 2
}

export function SectionHeader({
  title,
  highlight,
  description,
  badge,
  alignment = 'center',
  accentColor = 'green',
  className,
  titleClassName,
  headingLevel = 2
}: SectionHeaderProps) {
  const headerRef = useRef<HTMLElement>(null)
  const isInView = useInView(headerRef, marketingInView)
  const isCenter = alignment === 'center'
  const Heading = headingLevel === 1 ? 'h1' : 'h2'

  const accentClasses = {
    orange: {
      text: 'text-primary',
      gradient:
        'bg-linear-to-r from-primary to-primary/60 bg-clip-text text-transparent',
      line: 'from-primary to-transparent'
    },
    green: {
      text: 'text-success',
      gradient:
        'bg-linear-to-r from-success to-success/60 bg-clip-text text-transparent',
      line: 'from-success to-transparent'
    }
  }[accentColor]

  const renderTitle = () => {
    if (typeof title === 'string') {
      if (!highlight) return title

      return title.split(' ').map((word, i) => {
        const cleanWord = word.replace(/[.,]/g, '')
        const isHighlighted =
          cleanWord.toLowerCase() === highlight.toLowerCase()

        if (!isHighlighted) {
          return <Fragment key={i}>{word} </Fragment>
        }

        return (
          <span key={i} className={accentClasses.gradient}>
            {word}{' '}
          </span>
        )
      })
    }

    return title.map((part, i) => {
      const { text, type = 'default', br } = part

      let element: ReactNode

      switch (type) {
        case 'highlight':
          element = <span className={accentClasses.gradient}>{text}</span>
          break
        case 'accent':
          element = <span className={accentClasses.text}>{text}</span>
          break
        case 'muted':
          element = (
            <span className="text-muted-foreground font-light">{text}</span>
          )
          break
        case 'muted-italic':
          element = (
            <span className="text-muted-foreground font-light italic">
              {text}
            </span>
          )
          break
        default:
          element = text
      }

      return (
        <Fragment key={i}>
          {element}
          {i < title.length - 1 && ' '}
          {br ? <br className="hidden md:block" /> : null}
        </Fragment>
      )
    })
  }

  return (
    <header
      ref={headerRef}
      className={cn(
        'relative mb-10 flex flex-col',
        isCenter ? 'items-center text-center' : 'items-start text-left',
        className
      )}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        transition={marketingReveal()}
        className="w-full"
      >
        {badge && (
          <span
            className={cn(
              'mb-4 inline-block text-[10px] font-black tracking-[0.2em] uppercase',
              accentClasses.text
            )}
          >
            {badge}
          </span>
        )}

        <Heading
          className={cn(
            'text-foreground text-[2.2rem] leading-[1.1] font-bold tracking-tighter text-balance md:text-[3.2rem]',
            titleClassName
          )}
        >
          {renderTitle()}
        </Heading>

        <div
          className={cn(
            'mt-5 h-1 w-20 rounded-full bg-linear-to-r',
            isCenter && 'mx-auto',
            accentClasses.line
          )}
          aria-hidden="true"
        />

        {description && (
          <p
            className={cn(
              'text-muted-foreground mt-6 max-w-2xl text-[14px] leading-relaxed font-medium tracking-tight text-pretty',
              isCenter && 'mx-auto'
            )}
          >
            {description}
          </p>
        )}
      </motion.div>
    </header>
  )
}
