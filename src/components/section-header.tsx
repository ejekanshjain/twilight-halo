'use client'

import { motion } from 'framer-motion'
import { ReactNode } from 'react'
import { cn } from '~/lib/cn'

export type TitlePart = {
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
}

export function SectionHeader({
  title,
  highlight,
  description,
  badge,
  alignment = 'center',
  accentColor = 'green',
  className,
  titleClassName
}: SectionHeaderProps) {
  const isCenter = alignment === 'center'

  const accentClasses = {
    orange: {
      text: 'text-[#FF5A26]',
      gradient:
        'bg-linear-to-r from-[#FF5A26] to-[#FF9D00] bg-clip-text text-transparent',
      glow: 'bg-[#FF5A26]/10',
      line: 'from-[#FF5A26] to-transparent'
    },
    green: {
      text: 'text-[#22C55E]',
      gradient:
        'bg-linear-to-r from-[#22C55E] to-[#4ADE80] bg-clip-text text-transparent',
      glow: 'bg-[#22C55E]/10',
      line: 'from-[#22C55E] to-transparent'
    }
  }[accentColor]

  const renderTitle = () => {
    if (typeof title === 'string') {
      return title.split(' ').map((word, i) => {
        const cleanWord = word.replace(/[.,]/g, '')
        const isHighlighted =
          highlight && cleanWord.toLowerCase() === highlight.toLowerCase()

        if (isHighlighted) {
          return (
            <span key={i} className={accentClasses.gradient}>
              {word}{' '}
            </span>
          )
        }
        return <span key={i}>{word} </span>
      })
    }

    return title.map((part, i) => {
      const { text, type = 'default', br } = part

      let element: ReactNode = null

      switch (type) {
        case 'highlight':
          element = (
            <span key={i} className={accentClasses.gradient}>
              {text}
            </span>
          )
          break
        case 'accent':
          element = (
            <span key={i} className={accentClasses.text}>
              {text}
            </span>
          )
          break
        case 'muted':
          element = (
            <span key={i} className="font-light text-[#A1A1AA]">
              {text}
            </span>
          )
          break
        case 'muted-italic':
          element = (
            <span key={i} className="font-light text-[#A1A1AA] italic">
              {text}
            </span>
          )
          break
        default:
          element = <span key={i}>{text}</span>
      }

      return (
        <span key={i}>
          {element}
          {br ? <br className="hidden md:block" /> : ' '}
        </span>
      )
    })
  }

  return (
    <div
      className={cn(
        'relative mb-10 flex flex-col',
        isCenter ? 'items-center text-center' : 'items-start text-left',
        className
      )}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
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

        <h2
          className={cn(
            'text-[2.2rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[3.2rem] dark:text-white',
            titleClassName
          )}
        >
          {renderTitle()}
        </h2>

        {/* Dynamic Line */}
        <div
          className={cn(
            'mt-5 h-1 w-20 rounded-full bg-linear-to-r',
            isCenter ? 'mx-auto' : '',
            accentClasses.line
          )}
        />

        {description && (
          <p className="mx-auto mt-6 max-w-2xl text-[14px] leading-relaxed font-medium tracking-tight text-[#71717A] dark:text-[#A1A1AA]">
            {description}
          </p>
        )}
      </motion.div>
    </div>
  )
}
