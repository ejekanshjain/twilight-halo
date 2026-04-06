'use client'

import {
  LayoutDashboard,
  ListTree,
  ShoppingBag,
  TableProperties,
  UtensilsCrossed
} from 'lucide-react'
import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from '~/components/ui/sidebar'

export function NavMain() {
  const params = useParams()
  const pathname = usePathname()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) return null

  const items = [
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
    }
  ]

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Management</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(item => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                asChild
                tooltip={item.title}
                isActive={pathname === item.url}
              >
                <Link href={item.url}>
                  <item.icon />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
