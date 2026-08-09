import { z } from 'zod'
import {
  optionalCommentValidation,
  ratingCoerceValidation,
  stringValidation
} from '~/lib/validations'

export const submitReviewSchema = z.object({
  orderId: stringValidation,
  rating: ratingCoerceValidation,
  comment: optionalCommentValidation
})
