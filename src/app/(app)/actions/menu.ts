'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import z from 'zod'

export async function getItemsFromImages(formData: FormData) {
  try {
    const images = formData.getAll('images') as File[]
    if (!images.length) return []

    const imageData = []
    for (const image of images) {
      imageData.push({
        type: 'image' as const,
        image: await image.arrayBuffer()
      })
    }

    const result = await generateText({
      model: google('gemini-3.1-flash-lite-preview'),
      system:
        'You are a professional menu digitizer. Extract menu items from the images provided and return them as a structured JSON list.',
      messages: [{ role: 'user', content: imageData }],
      output: Output.object({
        schema: z.object({
          items: z.array(
            z.object({
              name: z.string(),
              type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
              category: z.object({
                name: z.string(),
                description: z.string().optional()
              }),
              description: z.string().optional(),
              price: z.number()
            })
          )
        })
      })
    })

    return result.output.items
  } catch (err) {
    console.error('Error in getItemsFromImages:', err)
    throw new Error('Failed to extract menu items from the images.')
  }
}
