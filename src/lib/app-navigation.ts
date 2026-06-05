import {
  Activity,
  BadgePercent,
  CreditCard,
  Home,
  ListTree,
  Palette,
  Repeat,
  Settings,
  ShoppingBag,
  Star,
  TableProperties,
  Ticket,
  Users,
  UtensilsCrossed,
  Zap
} from '~/components/animated-icons'
import { SidebarNavGroup } from '~/components/navigation-sidebar'
import { isManagerRole } from './rbac'

export function getAppNavigation(
  restaurantId: string,
  role: string
): SidebarNavGroup[] {
  const canManage = isManagerRole(role)

  const groups: SidebarNavGroup[] = [
    {
      label: 'Workspace',
      items: [
        {
          title: 'Dashboard',
          url: `/app/${restaurantId}/dashboard`,
          icon: Home
        },
        {
          title: 'Live Sessions',
          url: `/app/${restaurantId}/live-sessions`,
          icon: Activity
        },
        {
          title: 'Live Orders',
          url: `/app/${restaurantId}/orders/live`,
          icon: Zap,
          exact: true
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
        },
        ...(canManage
          ? [
              {
                title: 'Reviews',
                url: `/app/${restaurantId}/reviews`,
                icon: Star
              }
            ]
          : [])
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
    }
  ]

  if (canManage) {
    groups.splice(3, 0, {
      label: 'Billing',
      items: [
        {
          title: 'Subscription',
          url: `/app/${restaurantId}/billing`,
          icon: Repeat
        },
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
    })

    groups.push({
      label: 'Configuration',
      items: [
        {
          title: 'Members',
          url: `/app/${restaurantId}/members`,
          icon: Users
        },
        {
          title: 'Menu Appearance',
          url: `/app/${restaurantId}/menu-appearance`,
          icon: Palette
        },
        {
          title: 'Settings',
          url: `/app/${restaurantId}/settings`,
          icon: Settings
        }
      ]
    })
  }

  return groups
}
