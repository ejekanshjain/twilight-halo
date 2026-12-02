'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CookieSettingsButton } from '~/components/analytics/cookie-settings-button'
import { Logo } from '~/components/logo'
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
                <Logo size={32} showName={false} />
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
      <SidebarFooter>
        <a
          href={siteConfig.sourceCode.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-2 text-xs focus-visible:ring-3 focus-visible:outline-none"
        >
          {siteConfig.sourceCode.label}
        </a>
        <CookieSettingsButton
          onOpen={closeMobileSidebar}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-2 text-left text-xs focus-visible:ring-3 focus-visible:outline-none"
        />
      </SidebarFooter>
    </Sidebar>
  )
}
