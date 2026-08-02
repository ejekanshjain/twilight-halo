'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar
} from '~/components/ui/sidebar'
import { useDocsFromParam } from '~/lib/docs-href'
import { docsNavigation } from '~/lib/docs-navigation'
import { siteConfig } from '~/lib/siteConfig'

export function DocsSidebar() {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const { buildHref: docsHref } = useDocsFromParam()

  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false)
    }
  }

  return (
    <Sidebar collapsible="offcanvas" variant="sidebar">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Documentation">
              <Link href={docsHref('/docs')} onClick={closeMobileSidebar}>
                <div className="flex h-8 shrink-0 items-center">
                  <Image
                    src={siteConfig.logo}
                    alt={siteConfig.name}
                    width={144}
                    height={42}
                    className="h-8 w-auto object-contain dark:hidden"
                  />
                  <Image
                    src={siteConfig.logoDark}
                    alt={siteConfig.name}
                    width={144}
                    height={42}
                    className="hidden h-8 w-auto object-contain dark:block"
                  />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {siteConfig.name}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    Documentation
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {docsNavigation.map(section => (
          <SidebarGroup key={section.title}>
            <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map(item => {
                  const isPageLink = !item.href.includes('#')
                  const isActive = isPageLink && pathname === item.href

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive}>
                        <Link
                          href={docsHref(item.href)}
                          onClick={closeMobileSidebar}
                          aria-current={isActive ? 'page' : undefined}
                        >
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  )
}
