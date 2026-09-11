'use client'

import {
  BuildingIcon,
  LifeBuoyIcon,
  MailIcon,
  PackageCheckIcon,
  UsersIcon
} from 'lucide-react'
import Link from 'next/link'
import { getAdminDashboard } from '~/app/(admin)/actions/dashboard'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  chartColor,
  ChartSkeleton,
  prettyLabel,
  RecentTable,
  TrendArea
} from '~/components/dashboard/charts'
import { DashboardLoadError } from '~/components/dashboard/dashboard-load-error'
import { DateRangePicker } from '~/components/dashboard/date-range-picker'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { useDashboardRange } from '~/components/dashboard/use-dashboard-range'
import { SupportStatusBadge } from '~/components/support/support-ticket-shared'
import { Badge } from '~/components/ui/badge'
import { useSafeActionQuery } from '~/lib/safe-action-client'

// The platform dashboard aggregates in UTC, since it spans every restaurant
// and no single local zone applies. The range picker matches it.
const PLATFORM_TIME_ZONE = 'UTC'

export function AdminDashboard() {
  const { fromISO, toISO } = useDashboardRange(PLATFORM_TIME_ZONE)
  const { data, isLoading, isError, isFetching, refetch } = useSafeActionQuery(
    'admin-dashboard',
    getAdminDashboard,
    { from: fromISO, to: toISO },
    {
      staleTime: 60_000,
      placeholderData: prev => prev
    }
  )

  const hasData = data != null
  const loading = isLoading || (!hasData && isFetching)
  const showHardError = isError && !hasData && !isFetching
  const showSoftError = isError && hasData

  const kpis = data?.kpis
  const charts = data?.charts
  const lists = data?.lists

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm">
            Platform-wide metrics across all restaurants and customers.
          </p>
        </div>
        <DateRangePicker timeZone={PLATFORM_TIME_ZONE} />
      </div>

      {showHardError ? (
        <DashboardLoadError
          variant="page"
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}

      {showSoftError ? (
        <DashboardLoadError
          variant="banner"
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}

      {!showHardError ? (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total users"
              value={formatNumber(kpis?.totalUsers ?? 0)}
              delta={kpis?.newUsersDelta}
              hint={`+${formatNumber(kpis?.newUsers ?? 0)} this period`}
              icon={UsersIcon}
              loading={loading}
            />
            <StatCard
              label="Restaurants with plan"
              value={formatNumber(kpis?.assignedRestaurants ?? 0)}
              icon={PackageCheckIcon}
              loading={loading}
            />
            <StatCard
              label="Restaurants"
              value={formatNumber(kpis?.totalRestaurants ?? 0)}
              delta={kpis?.newRestaurantsDelta}
              hint={`+${formatNumber(kpis?.newRestaurants ?? 0)} this period`}
              icon={BuildingIcon}
              loading={loading}
            />
            <StatCard
              label="Open support tickets"
              value={formatNumber(kpis?.openTickets ?? 0)}
              icon={LifeBuoyIcon}
              loading={loading}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="New leads"
              value={formatNumber(kpis?.newLeads ?? 0)}
              delta={kpis?.newLeadsDelta}
              icon={MailIcon}
              loading={loading}
            />
          </div>

          {/* Trend charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="New signups"
              description="Users created in the selected period"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <TrendArea
                  data={charts?.signups ?? []}
                  dataKey="value"
                  label="New users"
                  color={chartColor(0)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="New restaurants"
              description="Workspaces created in the selected period"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <TrendArea
                  data={charts?.restaurants ?? []}
                  dataKey="value"
                  label="New restaurants"
                  color={chartColor(1)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Order volume"
              description="Customer orders across all restaurants"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <TrendArea
                  data={charts?.orderVolume ?? []}
                  dataKey="value"
                  label="Orders"
                  color={chartColor(2)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Assigned plans"
              description="Restaurants by their current plan"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <CategoryBars
                  data={(charts?.restaurantsByPlan ?? []).map(p => ({
                    label: p.plan ?? 'Unknown',
                    value: p.count
                  }))}
                  color={chartColor(3)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Support tickets by status"
              description="Distribution of all tickets"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <CategoryBars
                  data={(charts?.ticketsByStatus ?? []).map(t => ({
                    label: prettyLabel(t.status),
                    value: t.count
                  }))}
                  color={chartColor(4)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Top restaurants by orders"
              description="Most active restaurants this period"
              className="lg:col-span-2"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <CategoryBars
                  data={(charts?.topRestaurants ?? []).map(r => ({
                    label: r.name,
                    value: r.orders
                  }))}
                  color={chartColor(0)}
                />
              )}
            </ChartCard>
          </div>

          {/* Recent activity */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard title="Recent signups" contentClassName="px-0 sm:px-0">
              <RecentTable
                loading={loading}
                empty="No users yet"
                head={['User', 'Email']}
                rows={(lists?.recentSignups ?? []).map(u => [u.name, u.email])}
              />
            </ChartCard>

            <ChartCard
              title="Recent plan assignments"
              contentClassName="px-0 sm:px-0"
            >
              <RecentTable
                loading={loading}
                empty="No plan assignments yet"
                head={['Restaurant', 'Plan', 'Status']}
                rows={(lists?.recentPlanAssignments ?? []).map(assignment => [
                  assignment.restaurantName,
                  assignment.planName,
                  <Badge
                    key={assignment.id}
                    variant={assignment.isActive ? 'success' : 'secondary'}
                  >
                    {assignment.isActive ? 'Active' : 'Ended'}
                  </Badge>
                ])}
              />
            </ChartCard>

            <ChartCard
              title="Open support tickets"
              contentClassName="px-0 sm:px-0"
            >
              <RecentTable
                loading={loading}
                empty="No open tickets"
                head={['Ticket', 'Subject', 'Status']}
                rows={(lists?.recentTickets ?? []).map(t => [
                  <Link
                    key={t.id}
                    href={`/admin/support-tickets/${t.id}`}
                    className="font-medium hover:underline"
                  >
                    #{t.ticketNumber}
                  </Link>,
                  t.subject,
                  <SupportStatusBadge key={`${t.id}-s`} status={t.status} />
                ])}
              />
            </ChartCard>

            <ChartCard title="Recent leads" contentClassName="px-0 sm:px-0">
              <RecentTable
                loading={loading}
                empty="No leads yet"
                head={['Name', 'Subject']}
                rows={(lists?.recentLeads ?? []).map(l => [l.name, l.subject])}
              />
            </ChartCard>
          </div>
        </>
      ) : null}
    </div>
  )
}
