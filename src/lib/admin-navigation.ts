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
} from '~/components/animated-icons'
import { SidebarNavGroup } from '~/components/navigation-sidebar'

/**
 * Admin Panel Navigation Structure
 * Organized into logical groups
 */
export const adminNavigation: SidebarNavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/admin',
        exact: true,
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
    superadminOnly: true,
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

/**
 * Returns the admin navigation visible to the current user.
 *
 * Superadmin-only groups (e.g. Settings) are filtered out for `admin` users.
 *
 * @param isSuperAdmin - Whether the current user has the superadmin role.
 */
export const getAdminNavigation = (isSuperAdmin: boolean): SidebarNavGroup[] =>
  isSuperAdmin
    ? adminNavigation
    : adminNavigation.filter(group => !group.superadminOnly)
