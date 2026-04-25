import {
  CreditCard,
  LayoutDashboard,
  ListTree,
  ShoppingBag,
  TableProperties,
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
          icon: LayoutDashboard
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
        }
      ]
    }
  ]
}
