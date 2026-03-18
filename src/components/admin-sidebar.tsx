/**
 * @fileoverview Admin Panel Sidebar Navigation
 *
 * Provides hierarchical navigation for the admin panel with:
 * - Collapsible menu groups organized by functionality
 * - Active link highlighting based on current route
 * - Icon-based navigation with tooltips when collapsed
 * - Dropdown menus for child items when sidebar is collapsed
 * - Link to view the customer-facing store
 *
 * The sidebar can be collapsed to icon-only mode to save space.
 * When collapsed, items with children show a dropdown menu on click.
 *
 * @module app/(admin)/admin/_components/admin-sidebar
 */

'use client'

import { ChevronRight, LayoutGrid, ShoppingBag } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { FC } from 'react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '~/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar
} from '~/components/ui/sidebar'
import { adminNavigation, NavItem } from '~/lib/admin-navigation'

/**
 * Admin Sidebar Component
 *
 * **Features:**
 * - Hierarchical navigation with collapsible submenus
 * - Active route highlighting (exact match for /admin, prefix match for others)
 * - Icon tooltips when sidebar is collapsed
 * - Company branding in header
 * - Quick link to view customer-facing store
 * - Responsive collapse/expand behavior
 *
 * **Active State Logic:**
 * - Dashboard (/admin) requires exact match
 * - Other routes match if current path starts with the menu URL
 * - Parent items are highlighted if any child is active
 *
 * @param {Object} props - Component props
 * @param {string} props.companyName - Name of the company to display in sidebar header
 * @returns {JSX.Element} Collapsible sidebar navigation with all admin menu items
 */
export const AdminSidebar: FC<{
  companyName: string
}> = ({ companyName }) => {
  const pathname = usePathname()
  const { state, isMobile, setOpenMobile } = useSidebar()
  const isCollapsed = state === 'collapsed' && !isMobile

  const handleLinkClick = () => {
    if (isMobile) setOpenMobile(false)
  }

  /**
   * Determines if a URL matches the current route.
   * Special handling for dashboard to require exact match.
   */
  const isActive = (url: string) => {
    if (url === '/admin') return pathname === '/admin'
    return pathname === url || pathname.startsWith(url + '/')
  }

  /**
   * Determines if a sub-item URL is the active route, taking siblings into
   * account. Among all siblings that are a prefix of the current pathname,
   * only the longest (most specific) one is considered active. This prevents
   * a parent-like sibling (e.g. /admin/items) from staying highlighted when
   * a more specific sibling (e.g. /admin/items/categories) is the real match.
   */
  const isActiveSub = (url: string, siblingUrls: string[]) => {
    if (!isActive(url)) return false
    return !siblingUrls.some(
      s => s !== url && isActive(s) && s.length > url.length
    )
  }

  /**
   * Determines if a navigation group (with subitems) should be highlighted.
   * Returns true if the group itself or any of its children is active.
   */
  const isGroupActive = (item: NavItem) => {
    if (isActive(item.url)) return true
    return item.items?.some(sub => isActive(sub.url)) ?? false
  }

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      {/* Sidebar header with company branding */}
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/admin">
                <div className="bg-primary text-primary-foreground flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg">
                  <LayoutGrid className="size-4" />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5 leading-none group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-semibold">Admin Panel</span>
                  <span className="truncate text-xs">{companyName}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Main navigation content */}
      <SidebarContent>
        {/* Render each navigation group */}
        {adminNavigation.map(group => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(item =>
                  item.items ? (
                    isCollapsed ? (
                      /* Collapsed: show dropdown for items with children */
                      <SidebarMenuItem key={item.title}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <SidebarMenuButton
                              tooltip={item.title}
                              isActive={isGroupActive(item)}
                            >
                              {item.icon && <item.icon />}
                              <span>{item.title}</span>
                              <ChevronRight className="ml-auto transition-transform duration-200" />
                            </SidebarMenuButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            side="right"
                            align="start"
                            sideOffset={4}
                          >
                            <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {item.items.map(sub => (
                              <DropdownMenuItem
                                key={sub.url}
                                asChild
                                className={
                                  isActiveSub(
                                    sub.url,
                                    item.items!.map(s => s.url)
                                  )
                                    ? 'bg-accent font-medium'
                                    : ''
                                }
                              >
                                <Link href={sub.url} onClick={handleLinkClick}>
                                  {sub.title}
                                </Link>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </SidebarMenuItem>
                    ) : (
                      /* Expanded: show collapsible subitems */
                      <Collapsible
                        key={item.title}
                        asChild
                        defaultOpen={isGroupActive(item)}
                        className="group/collapsible"
                      >
                        <SidebarMenuItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuButton
                              tooltip={item.title}
                              isActive={isGroupActive(item)}
                            >
                              {item.icon && <item.icon />}
                              <span>{item.title}</span>
                              <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                            </SidebarMenuButton>
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <SidebarMenuSub>
                              {item.items.map(sub => (
                                <SidebarMenuSubItem key={sub.url}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isActiveSub(
                                      sub.url,
                                      item.items!.map(s => s.url)
                                    )}
                                  >
                                    <Link
                                      href={sub.url}
                                      onClick={handleLinkClick}
                                    >
                                      <span>{sub.title}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        </SidebarMenuItem>
                      </Collapsible>
                    )
                  ) : (
                    /* Render simple link for items without subitems */
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        asChild
                        tooltip={item.title}
                        isActive={isActive(item.url)}
                      >
                        <Link href={item.url} onClick={handleLinkClick}>
                          {item.icon && <item.icon />}
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* Footer with link to customer-facing store */}
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="View Store">
              <Link href="/" target="_blank">
                <ShoppingBag />
                <span>View Store</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
