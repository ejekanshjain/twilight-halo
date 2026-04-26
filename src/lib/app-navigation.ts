import {
  BadgePercent,
  CreditCard,
  Home,
  ListTree,
  Settings,
  ShoppingBag,
  TableProperties,
  Ticket,
  UtensilsCrossed
} from 'lucide-react'
import { SidebarNavGroup } from '~/components/navigation-sidebar'

export function getAppNavigation(restaurantId: string): SidebarNavGroup[] {
  return [
    {
      label: 'Management',
      items: [
        {
          title: 'Dashboard',
          url: `/app/${restaurantId}/dashboard`,
          icon: Home
        },
        {
          title: 'Categories',
          url: `/app/${restaurantId}/categories`,
          icon: ListTree
        },
        {
          title: 'Menu',
          url: `/app/${restaurantId}/menu`,
          icon: UtensilsCrossed
        },
        {
          title: 'Tax Classes',
          url: `/app/${restaurantId}/tax-classes`,
          icon: BadgePercent
        },
        {
          title: 'Tables',
          url: `/app/${restaurantId}/tables`,
          icon: TableProperties
        },
        {
          title: 'Orders',
          url: `/app/${restaurantId}/orders`,
          icon: ShoppingBag
        },
        {
          title: 'Payment Gateways',
          url: `/app/${restaurantId}/payment-gateways`,
          icon: CreditCard
        },
        {
          title: 'Support',
          url: `/app/${restaurantId}/support-tickets`,
          icon: Ticket
        }
      ]
    },
    {
      label: 'Configuration',
      items: [
        {
          title: 'Settings',
          url: `/app/${restaurantId}/settings`,
          icon: Settings
        }
      ]
    }
  ]
}
