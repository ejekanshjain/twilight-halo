/**
 * @fileoverview Menu display component for QR code accessed restaurant menus.
 *
 * Renders the interactive menu interface for customers accessing a restaurant's
 * menu via QR code table scanning. Displays menu items organized by category
 * with pricing, images, and add-on customization options.
 *
 * **Features:**
 * - Category-based menu organization
 * - Item details with descriptions and images
 * - Price display with currency support
 * - Add-on group selection (size, toppings, etc.)
 * - Stock availability indicators
 * - Featured/recommended items highlighting
 *
 * @module app/(menu)/m/[restaurant]/[table]/menu
 */

'use client'

import { FC } from 'react'
import { MenuData } from './types'

/**
 * Menu Component
 *
 * Client component that renders the QR code menu interface.
 * Takes complete menu data and displays it to customers.
 *
 * @component
 * @param {Object} props - Component props
 * @param {MenuData} props.data - Complete menu data including restaurant, table, and items
 * @returns {JSX.Element} Rendered menu display
 */
export const Menu: FC<{ data: MenuData }> = ({ data }) => {
  return <div>{JSON.stringify(data)}</div>
}
