'use client'

import { Loader2, Sparkles, Wand2 } from 'lucide-react'
import { useAction } from 'next-safe-action/hooks'
import { useState } from 'react'
import { generateThemeFromPromptAction } from '~/app/(app)/actions/restaurants'
import { Button } from '~/components/ui/button'
import { Textarea } from '~/components/ui/textarea'
import type { RestaurantTheme } from '~/lib/theme'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'

const EXAMPLE_PROMPTS = [
  'Rustic Italian trattoria with warm earthy terracotta tones',
  'Modern minimalist sushi bar with clean whites and deep navy',
  'Vibrant tropical café with bright greens and sunny yellows',
  'Bright cheerful family diner with playful pastel colors',
  'Elegant French bistro with soft blush pinks and muted grays'
]

export function AiThemeGenerator({
  restaurantId,
  onGenerated
}: {
  restaurantId: string
  onGenerated: (theme: RestaurantTheme) => void
}) {
  const [prompt, setPrompt] = useState('')
  const [justGenerated, setJustGenerated] = useState(false)

  const { execute, isExecuting } = useAction(generateThemeFromPromptAction, {
    onSuccess: ({ data }) => {
      if (data) {
        onGenerated(data as RestaurantTheme)
        setJustGenerated(true)
        setTimeout(() => setJustGenerated(false), 4000)
        toastSuccessMessage(
          'Theme generated! Preview it below and save when you are happy.'
        )
      }
    },
    onError: ({ error }) =>
      toastActionError(error, 'Failed to generate theme. Please try again.')
  })

  const handleGenerate = () => {
    if (!prompt.trim()) {
      toastErrorMessage('Please describe your restaurant theme first.')
      return
    }
    setJustGenerated(false)
    execute({ restaurantId, prompt: prompt.trim() })
  }

  return (
    <section className="border-border bg-card overflow-hidden rounded-lg border shadow-sm">
      {/* Gradient header */}
      <div className="border-border border-b bg-linear-to-r from-violet-500/10 via-purple-500/8 to-pink-500/10 p-5 lg:p-6">
        <div className="flex gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Generate with AI</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Describe your restaurant&apos;s personality and AI will craft a
              matching color palette for both light and dark modes.
            </p>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-5 p-5 lg:p-6">
        {/* Example prompts */}
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-medium">
            Try an example
          </p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map(example => (
              <button
                key={example}
                type="button"
                onClick={() => setPrompt(example)}
                className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  prompt === example
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {/* Textarea */}
        <div className="space-y-1.5">
          <p className="text-muted-foreground text-xs font-medium">
            Describe your theme
          </p>
          <Textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="e.g. A cozy candlelit Italian restaurant with warm terracotta walls, rustic wooden furniture, and a homely family atmosphere…"
            rows={3}
            maxLength={500}
            disabled={isExecuting}
          />
          <div className="flex items-center justify-between">
            <p className="text-muted-foreground text-xs">
              Mention ambiance, cuisine type, colors, or overall vibe.
            </p>
            <span className="text-muted-foreground shrink-0 font-mono text-xs">
              {prompt.length}/500
            </span>
          </div>
        </div>

        {/* Actions row */}
        <div className="flex items-center gap-3">
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={isExecuting || !prompt.trim()}
            className="gap-2"
          >
            {isExecuting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating palette…
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Generate theme
              </>
            )}
          </Button>

          {justGenerated && !isExecuting && (
            <span className="animate-in fade-in text-muted-foreground flex items-center gap-1.5 text-sm duration-300">
              <span className="text-emerald-500">✓</span>
              Applied to the preview. Scroll down to review.
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
