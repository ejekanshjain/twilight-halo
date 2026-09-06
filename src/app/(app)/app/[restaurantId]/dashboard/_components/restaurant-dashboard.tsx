'use client'

import {
  ArmchairIcon,
  BanknoteIcon,
  ChefHatIcon,
  ClockIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  StarIcon,
  TablePropertiesIcon,
  UtensilsCrossedIcon
} from 'lucide-react'
import Link from 'next/link'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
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
import { DashboardLoadError } from '~/components/dashboard/dashboard-load-error'
import { DateRangePicker } from '~/components/dashboard/date-range-picker'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { useDashboardRange } from '~/components/dashboard/use-dashboard-range'
import { Badge } from '~/components/ui/badge'
import { formatCurrency, formatCurrencyCompact } from '~/lib/format-currency'
import { formatDate } from '~/lib/format-date'
import { isManagerRole } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { salesOrderSourceLabel } from '~/lib/sales-order-source'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { QuotaUsage } from './quota-usage'

export function RestaurantDashboard() {
  const {
    id: restaurantId,
    currencyCode,
    role,
    timezone
  } = useRestaurantContext()
  const { fromISO, toISO } = useDashboardRange(timezone)

  const { data, isLoading, isError, isFetching, refetch } = useSafeActionQuery(
    `restaurant-dashboard-${restaurantId}`,
    getRestaurantDashboard,
    { restaurantId, from: fromISO, to: toISO },
    {
      staleTime: 60_000,
      placeholderData: prev => prev
    }
  )

  const hasData = data != null
  // Skeletons while first load or retry with no numbers yet. Never paint zeros
  // from a failed query: that looks like a dead trading day.
  const loading = isLoading || (!hasData && isFetching)
  const showHardError = isError && !hasData && !isFetching
  const showSoftError = isError && hasData

  const canSeeFinancials = data?.canSeeFinancials ?? isManagerRole(role)
  const op = data?.operational
  const fin = data?.financial

  const money = (v: number) => formatCurrency(currencyCode, v)
  const moneyCompact = (v: number) => formatCurrencyCompact(currencyCode, v)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground text-sm">
            {canSeeFinancials
              ? 'Sales, operations and menu performance.'
              : 'Live operations and order activity.'}
          </p>
        </div>
        <DateRangePicker timeZone={timezone} />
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
          {/* Financial KPIs (owner/admin only) */}
          {canSeeFinancials ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Revenue"
                value={money(fin?.revenue ?? 0)}
                delta={fin?.revenueDelta}
                hint="completed orders"
                icon={BanknoteIcon}
                loading={loading}
              />
              <StatCard
                label="Orders"
                value={formatNumber(fin?.orders ?? 0)}
                delta={fin?.ordersDelta}
                icon={ShoppingBagIcon}
                loading={loading}
              />
              <StatCard
                label="Avg order value"
                value={money(fin?.averageOrderValue ?? 0)}
                icon={ReceiptIcon}
                loading={loading}
              />
              <StatCard
                label="Payments received"
                value={money(fin?.paymentsReceived ?? 0)}
                icon={BanknoteIcon}
                loading={loading}
              />
            </div>
          ) : null}

          {/* Operational KPIs (all roles) */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            <StatCard
              label="Pending"
              value={formatNumber(op?.activeOrders.pending ?? 0)}
              icon={ClockIcon}
              loading={loading}
            />
            <StatCard
              label="Preparing"
              value={formatNumber(op?.activeOrders.preparing ?? 0)}
              icon={ChefHatIcon}
              loading={loading}
            />
            <StatCard
              label="Ready"
              value={formatNumber(op?.activeOrders.ready ?? 0)}
              icon={UtensilsCrossedIcon}
              loading={loading}
            />
            <StatCard
              label="Today's orders"
              value={formatNumber(op?.todayOrders ?? 0)}
              icon={ShoppingBagIcon}
              loading={loading}
            />
            <StatCard
              label="Active sessions"
              value={formatNumber(op?.activeSessions ?? 0)}
              icon={ArmchairIcon}
              loading={loading}
            />
            <StatCard
              label="Active tables"
              value={formatNumber(op?.activeTables ?? 0)}
              icon={TablePropertiesIcon}
              loading={loading}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {canSeeFinancials ? (
              <ChartCard
                title="Revenue"
                description="Completed-order revenue over time"
              >
                {loading ? (
                  <ChartSkeleton />
                ) : (
                  <TrendArea
                    data={fin?.revenueOverTime ?? []}
                    dataKey="value"
                    label="Revenue"
                    color={chartColor(0)}
                    valueFormatter={moneyCompact}
                  />
                )}
              </ChartCard>
            ) : null}

            <ChartCard title="Orders" description="Orders placed over time">
              {loading ? (
                <ChartSkeleton />
              ) : (
                <TrendArea
                  data={op?.ordersOverTime ?? []}
                  dataKey="value"
                  label="Orders"
                  color={chartColor(1)}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Order status"
              description="Breakdown for the selected period"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <CategoryDonut
                  data={(op?.orderStatusBreakdown ?? []).map(s => ({
                    label: prettyLabel(s.status),
                    value: s.count
                  }))}
                />
              )}
            </ChartCard>

            <ChartCard
              title="Order source"
              description="QR menu versus staff-placed orders"
            >
              {loading ? (
                <ChartSkeleton />
              ) : (
                <CategoryDonut
                  data={(op?.orderSourceBreakdown ?? []).map(s => ({
                    label: salesOrderSourceLabel(s.source),
                    value: s.count
                  }))}
                />
              )}
            </ChartCard>

            <ChartCard title="Peak hours" description="Orders by hour of day">
              {loading ? (
                <ChartSkeleton />
              ) : (
                <TimeBars
                  data={op?.peakHours ?? []}
                  dataKey="orders"
                  xKey="hour"
                  label="Orders"
                  color={chartColor(2)}
                  labelFormatter={v => `${v}:00`}
                />
              )}
            </ChartCard>

            {canSeeFinancials ? (
              <>
                <ChartCard
                  title="Top items by revenue"
                  description="Best-selling items this period"
                >
                  {loading ? (
                    <ChartSkeleton />
                  ) : (
                    <CategoryBars
                      data={(fin?.topItemsByRevenue ?? []).map(i => ({
                        label: i.name,
                        value: i.revenue
                      }))}
                      color={chartColor(3)}
                      valueFormatter={money}
                    />
                  )}
                </ChartCard>

                <ChartCard
                  title="Revenue by category"
                  description="Category contribution to sales"
                >
                  {loading ? (
                    <ChartSkeleton />
                  ) : (
                    <CategoryBars
                      data={(fin?.revenueByCategory ?? []).map(c => ({
                        label: c.category,
                        value: c.revenue
                      }))}
                      color={chartColor(4)}
                      valueFormatter={money}
                    />
                  )}
                </ChartCard>

                <ChartCard
                  title="Top tables by revenue"
                  description="Highest-earning tables this period"
                >
                  {loading ? (
                    <ChartSkeleton />
                  ) : (
                    <CategoryBars
                      data={(fin?.topTables ?? []).map(t => ({
                        label: t.name,
                        value: t.revenue
                      }))}
                      color={chartColor(0)}
                      valueFormatter={money}
                    />
                  )}
                </ChartCard>

                <ChartCard
                  title="Customer ratings"
                  description={
                    fin?.rating.count
                      ? `${fin.rating.average.toFixed(1)} all-time average from ${formatNumber(fin.rating.count)} ratings`
                      : 'No ratings yet'
                  }
                  action={
                    <span className="text-muted-foreground inline-flex items-center gap-1 text-sm">
                      <StarIcon className="fill-warning text-warning size-4" />
                      {(fin?.rating.average ?? 0).toFixed(1)}
                    </span>
                  }
                >
                  {loading ? (
                    <ChartSkeleton />
                  ) : (
                    <CategoryBars
                      data={(fin?.rating.distribution ?? []).map(r => ({
                        label: `${r.stars} ★`,
                        value: r.count
                      }))}
                      color={chartColor(1)}
                    />
                  )}
                </ChartCard>
              </>
            ) : (
              <ChartCard
                title="Top items"
                description="Most-ordered items by quantity"
              >
                {loading ? (
                  <ChartSkeleton />
                ) : (
                  <CategoryBars
                    data={(op?.topItemsByQuantity ?? []).map(i => ({
                      label: i.name,
                      value: i.quantity
                    }))}
                    color={chartColor(3)}
                  />
                )}
              </ChartCard>
            )}
          </div>

          {/* Needs attention queue (all roles) */}
          <ChartCard
            title="Needs attention"
            description="Open orders awaiting action"
            contentClassName="px-0 sm:px-0"
          >
            <RecentTable
              loading={loading}
              empty="No open orders right now"
              head={
                canSeeFinancials
                  ? [
                      'Order',
                      'Customer',
                      'Table',
                      'Source',
                      'Status',
                      'Total',
                      'Time'
                    ]
                  : ['Order', 'Customer', 'Table', 'Source', 'Status', 'Time']
              }
              rows={(op?.needsAttention ?? []).map(o => {
                const cells = [
                  <Link
                    key={o.id}
                    href={`/app/${restaurantId}/orders/${o.id}`}
                    className="font-medium hover:underline"
                  >
                    #{o.orderNumber}
                  </Link>,
                  o.customerName,
                  o.tableName ?? '-',
                  salesOrderSourceLabel(o.source),
                  <Badge key={`${o.id}-s`} variant="secondary">
                    {prettyLabel(o.status)}
                  </Badge>,
                  ...(canSeeFinancials ? [money(o.total ?? 0)] : []),
                  formatDate(o.createdAt, {
                    short: true,
                    noYear: true,
                    time: true,
                    timeZone: timezone
                  })
                ]
                return cells
              })}
            />
          </ChartCard>

          {/* Plan quota usage (owner/admin only), last on the page */}
          {canSeeFinancials ? <QuotaUsage restaurantId={restaurantId} /> : null}
        </>
      ) : null}
    </div>
  )
}
