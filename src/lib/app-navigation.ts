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
      label: 'Workspace',
      items: [
        {
          title: 'Dashboard',
          url: `/app/${restaurantId}/dashboard`,
          icon: Home
        }
      ]
    },
    {
      label: 'Menu Setup',
      items: [
        {
          title: 'Categories',
          url: `/app/${restaurantId}/categories`,
          icon: ListTree
        },
        {
          title: 'Menu',
          url: `/app/${restaurantId}/menu`,
          icon: UtensilsCrossed
        }
      ]
    },
    {
      label: 'Operations',
      items: [
        {
          title: 'Tables',
          url: `/app/${restaurantId}/tables`,
          icon: TableProperties
        },
        {
          title: 'Orders',
          url: `/app/${restaurantId}/orders`,
          icon: ShoppingBag
        }
      ]
    },
    {
      label: 'Billing',
      items: [
        {
          title: 'Tax Classes',
          url: `/app/${restaurantId}/tax-classes`,
          icon: BadgePercent
        },
        {
          title: 'Payment Gateways',
          url: `/app/${restaurantId}/payment-gateways`,
          icon: CreditCard
        }
      ]
    },
    {
      label: 'Help',
      items: [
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
