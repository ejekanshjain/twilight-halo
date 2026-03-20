/**
 * @fileoverview Admin Panel Navigation Configuration
 *
 * Shared navigation structure used by the admin sidebar and command search.
 * Organized into logical groups for easy discovery.
 *
 * @module app/(admin)/admin/_lib/admin-navigation
 */

import {
  CreditCard,
  Home,
  MessageSquare,
  Package,
  Repeat,
  Ticket,
  Users,
  Utensils
} from 'lucide-react'
import { FC } from 'react'

export type NavItem = {
  title: string
  url: string
  icon?: FC<{ className?: string }>
  items?: { title: string; url: string }[]
}

export type NavGroup = {
  label: string
  items: NavItem[]
}

/**
 * Admin Panel Navigation Structure
 * Organized into logical groups
 */
export const adminNavigation: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/admin',
        icon: Home
      }
    ]
  },
  {
    label: 'Customers',
    items: [
      {
        title: 'All Restaurants',
        url: '/admin/restaurants',
        icon: Utensils
      },
      {
        title: 'Support Tickets',
        url: '/admin/support-tickets',
        icon: Ticket
      },
      {
        title: 'Feedbacks',
        url: '/admin/feedbacks',
        icon: MessageSquare
      },
      {
        title: 'Contact Leads',
        url: '/admin/contact-leads',
        icon: MessageSquare
      }
    ]
  },
  {
    label: 'Subscriptions & Billing',
    items: [
      {
        title: 'All Plans',
        url: '/admin/plans',
        icon: Package
      },
      {
        title: 'All Subscriptions',
        url: '/admin/subscriptions',
        icon: Repeat
      }
    ]
  },
  {
    label: 'Settings',
    items: [
      {
        title: 'Users & Roles',
        url: '/admin/settings/users',
        icon: Users
      },
      {
        title: 'Payment Gateways',
        url: '/admin/settings/payment-gateways',
        icon: CreditCard
      }
    ]
  }
]
