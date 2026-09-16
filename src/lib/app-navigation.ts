import {
  Activity,
  BadgePercent,
  BarChart3,
  FileText,
  Home,
  ListTree,
  Palette,
  Receipt,
  Settings,
  ShoppingBag,
  Star,
  TableProperties,
  Ticket,
  Users,
  UtensilsCrossed,
  Zap
} from 'lucide-react'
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
        {
          title: 'Invoices',
          url: `/app/${restaurantId}/invoices`,
          icon: FileText
        },
        ...(canManage
          ? [
              {
                title: 'Reviews',
                url: `/app/${restaurantId}/reviews`,
                icon: Star
              },
              {
                title: 'Reports',
                url: `/app/${restaurantId}/reports`,
                icon: BarChart3
              }
            ]
          : [])
      ]
    }
  ]

  if (canManage) {
    groups.push({
      label: 'Help',
      items: [
        {
          title: 'Support',
          url: `/app/${restaurantId}/support-tickets`,
          icon: Ticket
        }
      ]
    })
  }

  if (canManage) {
    groups.push({
      label: 'Configuration',
      items: [
        {
          title: 'Tax Classes',
          url: `/app/${restaurantId}/tax-classes`,
          icon: BadgePercent
        },
        {
          title: 'Charges',
          url: `/app/${restaurantId}/charges`,
          icon: Receipt
        },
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
