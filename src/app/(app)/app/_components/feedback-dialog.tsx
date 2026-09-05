'use client'

import { MessageCircle, Star } from 'lucide-react'
import { useAction } from 'next-safe-action/hooks'
import { useParams } from 'next/navigation'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'
import { Textarea } from '~/components/ui/textarea'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'
import { createFeedbackAction } from '../../actions/feedbacks'

export function FeedbackDialog() {
  const params = useParams()
  const restaurantId =
    typeof params?.restaurantId === 'string' ? params.restaurantId : undefined
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')

  const { execute, isExecuting } = useAction(createFeedbackAction, {
    onSuccess: () => {
      toastSuccessMessage('Thanks for the feedback')
      setOpen(false)
      setRating(5)
      setComment('')
    },
    onError: ({ error }) => {
      toastActionError(error, 'Failed to submit feedback')
    }
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={restaurantId ? 'inline-flex' : 'hidden'}
          aria-label="Share feedback"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Feedback</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share Feedback</DialogTitle>
          <DialogDescription>
            Tell us what is working well or what should be better.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-1">
            {Array.from({ length: 5 }, (_, index) => {
              const value = index + 1
              return (
                <Button
                  key={value}
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setRating(value)}
                  aria-label={`${value} star rating`}
                >
                  <Star
                    className={`h-5 w-5 ${
                      value <= rating
                        ? 'fill-warning text-warning'
                        : 'text-muted-foreground'
                    }`}
                  />
                </Button>
              )
            })}
          </div>

          <Textarea
            value={comment}
            onChange={event => setComment(event.target.value)}
            placeholder="Write your feedback…"
            className="min-h-32"
          />
        </div>

        <DialogFooter>
          <Button
            onClick={() =>
              restaurantId && execute({ restaurantId, rating, comment })
            }
            disabled={isExecuting || !comment.trim()}
          >
            Submit feedback
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
