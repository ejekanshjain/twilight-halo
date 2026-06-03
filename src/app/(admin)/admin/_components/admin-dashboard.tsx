'use client'

import {
  BuildingIcon,
  CreditCardIcon,
  LifeBuoyIcon,
  MailIcon,
  UsersIcon
} from 'lucide-react'
import Link from 'next/link'
import { getAdminDashboard } from '~/app/(admin)/actions/dashboard'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  CategoryDonut,
  chartColor,
  ChartSkeleton,
  prettyLabel,
  RecentTable,
  TimeBars,
  TrendArea
} from '~/components/dashboard/charts'
import { DateRangePicker } from '~/components/dashboard/date-range-picker'
import {
  formatCurrency,
  formatCurrencyCompact,
  formatDateLabel,
  formatNumber
} from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { useDashboardRange } from '~/components/dashboard/use-dashboard-range'
import { Badge } from '~/components/ui/badge'
import { useSafeActionQuery } from '~/lib/safe-action-client'

export function AdminDashboard({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const { fromISO, toISO } = useDashboardRange()
  const { data, isLoading } = useSafeActionQuery(
    'admin-dashboard',
    getAdminDashboard,
    { from: fromISO, to: toISO },
    { placeholderData: prev => prev }
  )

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
        <DateRangePicker />
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total users"
          value={formatNumber(kpis?.totalUsers ?? 0)}
          delta={kpis?.newUsersDelta}
          hint={`+${formatNumber(kpis?.newUsers ?? 0)} this period`}
          icon={UsersIcon}
          loading={isLoading}
        />
        <StatCard
          label="Active subscriptions"
          value={formatNumber(kpis?.activeSubscriptions ?? 0)}
          icon={CreditCardIcon}
          loading={isLoading}
        />
        <StatCard
          label="Restaurants"
          value={formatNumber(kpis?.totalRestaurants ?? 0)}
          delta={kpis?.newRestaurantsDelta}
          hint={`+${formatNumber(kpis?.newRestaurants ?? 0)} this period`}
          icon={BuildingIcon}
          loading={isLoading}
        />
        <StatCard
          label="Open support tickets"
          value={formatNumber(kpis?.openTickets ?? 0)}
          icon={LifeBuoyIcon}
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="New leads"
          value={formatNumber(kpis?.newLeads ?? 0)}
          delta={kpis?.newLeadsDelta}
          icon={MailIcon}
          loading={isLoading}
        />
        {isSuperAdmin &&
          (kpis?.mrrByCurrency ?? []).map(m => (
            <StatCard
              key={m.currency}
              label={`MRR (${m.currency})`}
              value={formatCurrency(m.amount, m.currency)}
              icon={CreditCardIcon}
              loading={isLoading}
            />
          ))}
      </div>

      {/* Trend charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="New signups"
          description="Users created in the selected period"
        >
          {isLoading ? (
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
          {isLoading ? (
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
          {isLoading ? (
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
          title="Subscriptions by status"
          description="All subscriptions by current status"
        >
          {isLoading ? (
            <ChartSkeleton />
          ) : (
            <CategoryDonut
              data={(charts?.subscriptionStatus ?? []).map(s => ({
                label: prettyLabel(s.status),
                value: s.count
              }))}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Active plans"
          description="Active subscriptions per plan"
        >
          {isLoading ? (
            <ChartSkeleton />
          ) : (
            <CategoryBars
              data={(charts?.subsByPlan ?? []).map(p => ({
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
          {isLoading ? (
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
          {isLoading ? (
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

        {isSuperAdmin &&
          charts?.revenueByCurrency?.currencies.map((currency, i) => (
            <ChartCard
              key={currency}
              title={`Revenue collected (${currency})`}
              description="Paid subscription invoices"
            >
              <TimeBars
                data={charts.revenueByCurrency!.series}
                dataKey={currency}
                label={`Revenue (${currency})`}
                color={chartColor(i + 1)}
                valueFormatter={v => formatCurrencyCompact(v, currency)}
                labelFormatter={v => formatDateLabel(String(v))}
              />
            </ChartCard>
          ))}
      </div>

      {/* Recent activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Recent signups" contentClassName="px-0 sm:px-0">
          <RecentTable
            loading={isLoading}
            empty="No users yet"
            head={['User', 'Email']}
            rows={(lists?.recentSignups ?? []).map(u => [u.name, u.email])}
          />
        </ChartCard>

        <ChartCard title="Recent subscriptions" contentClassName="px-0 sm:px-0">
          <RecentTable
            loading={isLoading}
            empty="No subscriptions yet"
            head={['Customer', 'Plan', 'Status']}
            rows={(lists?.recentSubscriptions ?? []).map(s => [
              s.userName ?? s.userEmail ?? '-',
              s.planName ?? '-',
              <Badge key={s.id} variant="secondary">
                {prettyLabel(s.status)}
              </Badge>
            ])}
          />
        </ChartCard>

        <ChartCard title="Open support tickets" contentClassName="px-0 sm:px-0">
          <RecentTable
            loading={isLoading}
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
              <Badge key={`${t.id}-s`} variant="secondary">
                {prettyLabel(t.status)}
              </Badge>
            ])}
          />
        </ChartCard>

        <ChartCard title="Recent leads" contentClassName="px-0 sm:px-0">
          <RecentTable
            loading={isLoading}
            empty="No leads yet"
            head={['Name', 'Subject']}
            rows={(lists?.recentLeads ?? []).map(l => [l.name, l.subject])}
          />
        </ChartCard>
      </div>
    </div>
  )
}
