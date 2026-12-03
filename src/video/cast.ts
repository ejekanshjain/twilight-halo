// The fictional restaurant and guest the product video films. The setup
// script and the scenes both read them, so the rows the video creates can be
// found and tidied away later.

import { DEMO_TABLE } from '~/lib/constants'

/** The seeded restaurant on screen. The homepage menu link points here too. */
export const RESTAURANT_SLUG = DEMO_TABLE.restaurantSlug

/** A table with no open session in the sample data, so the bill shows one order. */
export const TABLE_NAME = 'Table 4'

/** The guest who orders on camera. */
export const GUEST = { name: 'Maya Collins', phone: '+44 7700 900123' }
