/**
 * @fileoverview Admin page for managing platform users.
 *
 * Displays a data table of all registered users with detailed information.
 * Allows filtering by role and status, searching, and sorting.
 *
 * **Features:**
 * - Search by name or email
 * - Filter by role (retrieved dynamically from database)
 * - Filter by status (Active or Banned)
 * - Sort by name, email, role, or creation date
 * - Display user avatar with fallback initials
 * - Show email verification status
 * - Display phone numbers
 * - Server-paginated results
 *
 * **Columns:**
 * - User avatar with name/email
 * - Email verification status
 * - Role badge
 * - Account status (Active/Banned)
 * - Creation date
 * - Last updated date
 *
 * @module app/(admin)/admin/settings/users/page
 */

'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import {
  Ban,
  Edit,
  MoreHorizontal,
  Plus,
  Trash2,
  UserCog,
  Users
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { FC, useState } from 'react'
import { DataTable } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { admin } from '~/lib/auth-client'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastErrorMessage, toastSuccessMessage } from '~/lib/toast-message'
import { getDistinctRoles, getUsers } from '../../../actions/users'

/** Shape of a user row returned by the server action. */
type User = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  role: string | null
  banned: boolean | null
  phone: string | null
  createdAt: Date
  updatedAt: Date
}

/**
 * Per-row actions cell for the Users table.
 * Provides an impersonation button that uses Better Auth's admin client
 * to create an impersonated session for the selected user.
 */
const UserActionsCell: FC<{
  userId: string
  banned: boolean | null
}> = ({ userId, banned }) => {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const queryClient = useQueryClient()

  const handleImpersonate = async () => {
    try {
      setIsLoading(true)

      await admin.impersonateUser({ userId })

      // After impersonation, redirect into the app area as the selected user
      router.push('/app')
    } catch (error) {
      console.error('Failed to impersonate user:', error)
      setIsLoading(false)
    }
  }

  const handleToggleBan = async () => {
    const confirmed = window.confirm(
      banned
        ? 'Are you sure you want to unban this user?'
        : 'Are you sure you want to ban this user? They will no longer be able to sign in.'
    )

    if (!confirmed) return

    try {
      setIsLoading(true)

      const action = banned ? admin.unbanUser : admin.banUser
      const { error } = await action({ userId })

      if (error) {
        toastErrorMessage(
          error.message ||
            (banned ? 'Failed to unban user' : 'Failed to ban user')
        )
      } else {
        toastSuccessMessage(
          banned ? 'User unbanned successfully' : 'User banned successfully'
        )
        queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      }
    } catch (error) {
      console.error('Failed to toggle ban for user:', error)
      toastErrorMessage(banned ? 'Failed to unban user' : 'Failed to ban user')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          aria-label="User actions"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => router.push(`/admin/settings/users/${userId}`)}
        >
          <Edit className="mr-2 h-4 w-4" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isLoading} onClick={handleImpersonate}>
          <UserCog className="mr-2 h-4 w-4" /> Impersonate
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isLoading} onClick={handleToggleBan}>
          <Ban className="mr-2 h-4 w-4" />
          {banned ? 'Unban user' : 'Ban user'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={isLoading}
          onClick={async () => {
            const confirmed = window.confirm(
              'Are you sure you want to delete this user? This action cannot be undone.'
            )

            if (!confirmed) return

            try {
              setIsLoading(true)
              const { error } = await admin.removeUser({ userId })

              if (error) {
                toastErrorMessage(error.message || 'Failed to delete user')
              } else {
                toastSuccessMessage('User deleted successfully')
                queryClient.invalidateQueries({ queryKey: ['admin-users'] })
              }
            } catch (error) {
              console.error('Failed to delete user:', error)
              toastErrorMessage('Failed to delete user')
            } finally {
              setIsLoading(false)
            }
          }}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Static filter definitions for the DataTable toolbar. */
const filters: DataTableFilter[] = [
  {
    id: 'role',
    label: 'Role',
    action: getDistinctRoles,
    queryKey: 'admin-distinct-roles'
  },
  {
    id: 'banned',
    label: 'Status',
    options: [
      { label: 'Active', value: false },
      { label: 'Banned', value: true }
    ]
  }
]

/** Returns initials from a name string. */
const getInitials = (name: string) =>
  name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

/** Column definitions for the users DataTable. */
const columns: ColumnDef<User, any>[] = [
  {
    accessorKey: 'name',
    header: 'User',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <Avatar className="h-8 w-8">
          <AvatarImage src={row.original.image ?? undefined} />
          <AvatarFallback className="text-xs">
            {getInitials(row.original.name)}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span className="font-medium">{row.original.name}</span>
          <span className="text-muted-foreground text-xs">
            {row.original.email}
          </span>
        </div>
      </div>
    )
  },
  {
    accessorKey: 'phone',
    header: 'Phone',
    enableSorting: true,
    cell: ({ row }) => (
      <span className="text-sm">{row.original.phone || '-'}</span>
    )
  },
  {
    accessorKey: 'role',
    header: 'Role',
    cell: ({ row }) => (
      <Badge variant="outline" className="capitalize">
        {row.original.role ?? 'user'}
      </Badge>
    )
  },
  {
    accessorKey: 'banned',
    header: 'Status',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.banned ? 'destructive' : 'default'}>
        {row.original.banned ? 'Banned' : 'Active'}
      </Badge>
    )
  },
  {
    accessorKey: 'emailVerified',
    header: 'Verified',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.emailVerified ? 'default' : 'secondary'}>
        {row.original.emailVerified ? 'Verified' : 'Unverified'}
      </Badge>
    )
  },
  {
    accessorKey: 'createdAt',
    header: 'Joined',
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
  },
  {
    id: 'actions',
    header: 'Actions',
    enableSorting: false,
    cell: ({ row }) => (
      <UserActionsCell userId={row.original.id} banned={row.original.banned} />
    )
  }
]

/** Admin page component – lists users with search, filters & pagination. */
export default function UsersPage() {
  /** URL-synced query parameters driving server-side pagination, sorting & filtering. */
  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString,
    filters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
  })

  const params = {
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as
      | 'name'
      | 'email'
      | 'createdAt'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  /** Fetch users from server action; re-fetches when `params` change. */
  const { data, isLoading } = useSafeActionQuery(
    'admin-users',
    getUsers,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Users"
        description="Manage users and their roles for your store."
        icon={Users}
      >
        <Button size="lg" asChild>
          <Link href="/admin/settings/users/new">
            <Plus /> New User
          </Link>
        </Button>
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search users..."
        manualPagination
        manualSorting
        pageIndex={params.page - 1}
        pageSize={params.limit}
        filters={filters}
        activeFilters={params.filters ?? {}}
        onParamsChange={({ page, limit, sortBy, sortOrder, search, filters }) =>
          setQueryState({
            page,
            limit,
            sortBy: sortBy ?? null,
            sortOrder: sortOrder ?? null,
            search: search ?? null,
            filters: filters ?? null
          })
        }
      />
    </div>
  )
}
