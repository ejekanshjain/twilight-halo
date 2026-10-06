'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  MoreHorizontal,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Trash2,
  UserCog,
  XCircle
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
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
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import {
  cancelInvitationAction,
  getInvitationsAction,
  getMembersAction,
  removeMemberAction,
  resendInvitationAction
} from '../../../../actions/members'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { ChangeRoleDialog } from './change-role-dialog'
import { InviteMemberDialog } from './invite-member-dialog'

type MemberRow = {
  id: string
  userId: string
  name: string
  email: string
  image: string | null
  role: 'owner' | 'admin' | 'staff'
  createdAt: Date
  isOwner: boolean
  isSelf: boolean
}

type InvitationRow = {
  id: string
  email: string
  role: 'owner' | 'admin' | 'staff'
  status: 'pending' | 'accepted' | 'revoked' | 'expired' | 'declined'
  expiresAt: Date
  acceptedAt: Date | null
  createdAt: Date
  invitedByName: string | null
}

const roleColor = (role: string) => {
  switch (role) {
    case 'owner':
      return 'bg-info/15 text-info'
    case 'admin':
      return 'bg-warning/15 text-warning'
    case 'staff':
    default:
      return 'bg-muted text-foreground'
  }
}

const statusColor = (status: InvitationRow['status']) => {
  switch (status) {
    case 'pending':
      return 'bg-warning/15 text-warning'
    case 'accepted':
      return 'bg-success/15 text-success'
    case 'revoked':
    case 'expired':
    case 'declined':
    default:
      return 'bg-destructive/15 text-destructive'
  }
}

function getInitials(name: string, email: string) {
  const source = (name || email || '').trim()
  if (!source) return '?'
  const parts = source.split(/\s+/)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
}

export function MembersContent({
  restaurantId,
  canSendInvitations
}: {
  restaurantId: string
  canSendInvitations: boolean
}) {
  const { timezone } = useRestaurantContext()
  const queryClient = useQueryClient()
  const router = useRouter()

  // Members query state
  const [memberQuery, setMemberQuery] = useQueryStates(
    {
      mPage: parseAsInteger.withDefault(1),
      mLimit: parseAsInteger.withDefault(10),
      mSortBy: parseAsString,
      mSortOrder: parseAsString,
      mSearch: parseAsString,
      mFilters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
    },
    { history: 'replace' }
  )

  // Invitations query state
  const [inviteQuery, setInviteQuery] = useQueryStates(
    {
      iPage: parseAsInteger.withDefault(1),
      iLimit: parseAsInteger.withDefault(10),
      iSortBy: parseAsString,
      iSortOrder: parseAsString,
      iSearch: parseAsString,
      iFilters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
    },
    { history: 'replace' }
  )

  const memberParams = {
    restaurantId,
    page: memberQuery.mPage,
    limit: memberQuery.mLimit,
    sortBy: (memberQuery.mSortBy ?? undefined) as
      'name' | 'email' | 'role' | 'createdAt' | undefined,
    sortOrder: (memberQuery.mSortOrder ?? undefined) as
      SortOrderEnum | undefined,
    search: memberQuery.mSearch ?? undefined,
    filters: memberQuery.mFilters ?? undefined
  }

  const inviteParams = {
    restaurantId,
    page: inviteQuery.iPage,
    limit: inviteQuery.iLimit,
    sortBy: (inviteQuery.iSortBy ?? undefined) as
      'email' | 'role' | 'createdAt' | undefined,
    sortOrder: (inviteQuery.iSortOrder ?? undefined) as
      SortOrderEnum | undefined,
    search: inviteQuery.iSearch ?? undefined,
    filters: inviteQuery.iFilters ?? undefined
  }

  const {
    data: memberData,
    isLoading: membersLoading,
    refetch: refetchMembers
  } = useSafeActionQuery(
    `members-${restaurantId}`,
    getMembersAction,
    memberParams
  )

  const {
    data: inviteData,
    isLoading: invitesLoading,
    refetch: refetchInvites
  } = useSafeActionQuery(
    `invitations-${restaurantId}`,
    getInvitationsAction,
    inviteParams
  )

  const handleRemoveMember = async (member: MemberRow) => {
    const leaving = member.isSelf
    if (
      !confirm(
        leaving
          ? 'Leave this restaurant? You will lose access immediately.'
          : `Remove ${member.name} from the restaurant? They will lose access immediately.`
      )
    )
      return

    const result = await removeMemberAction({
      restaurantId,
      membershipId: member.id
    })

    if (toastIfActionFailed(result)) return

    if (leaving) {
      toastSuccessMessage('You left the restaurant')
      router.push('/app')
      return
    }

    toastSuccessMessage(`${member.name} removed from the restaurant`)
    void refetchMembers()
  }

  const handleCancelInvite = async (invitation: InvitationRow) => {
    if (!confirm(`Cancel the invitation for ${invitation.email}?`)) return

    const result = await cancelInvitationAction({
      restaurantId,
      invitationId: invitation.id
    })

    if (toastIfActionFailed(result)) return

    toastSuccessMessage('Invitation cancelled')
    void refetchInvites()
  }

  const handleResendInvite = async (invitation: InvitationRow) => {
    const result = await resendInvitationAction({
      restaurantId,
      invitationId: invitation.id
    })

    if (toastIfActionFailed(result)) return

    toastSuccessMessage(`Invitation resent to ${invitation.email}`)
    queryClient.invalidateQueries({
      queryKey: [`invitations-${restaurantId}`]
    })
  }

  const memberFilters: DataTableFilter[] = [
    {
      id: 'role',
      label: 'Role',
      options: [
        { label: 'Owner', value: 'owner' },
        { label: 'Admin', value: 'admin' },
        { label: 'Staff', value: 'staff' }
      ]
    }
  ]

  const inviteFilters: DataTableFilter[] = [
    {
      id: 'status',
      label: 'Status',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Accepted', value: 'accepted' },
        { label: 'Revoked', value: 'revoked' },
        { label: 'Expired', value: 'expired' },
        { label: 'Declined', value: 'declined' }
      ]
    }
  ]

  const memberColumns: DataTableColumnDef<MemberRow>[] = [
    {
      accessorKey: 'name',
      header: 'Member',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Avatar size="sm">
            {row.original.image ? (
              <AvatarImage src={row.original.image} alt={row.original.name} />
            ) : null}
            <AvatarFallback>
              {getInitials(row.original.name, row.original.email)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-medium">{row.original.name}</span>
            <span className="text-muted-foreground text-xs">
              {row.original.email}
            </span>
          </div>
        </div>
      )
    },
    {
      accessorKey: 'role',
      header: 'Role',
      enableSorting: true,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal capitalize ${roleColor(row.original.role)}`}
        >
          {row.original.role}
        </Badge>
      )
    },
    {
      accessorKey: 'createdAt',
      header: 'Joined',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, { short: true, timeZone: timezone })
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        if (row.original.isOwner) {
          return (
            <span className="text-muted-foreground text-xs italic">Owner</span>
          )
        }

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">Open actions</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!row.original.isSelf ? (
                <ChangeRoleDialog
                  restaurantId={restaurantId}
                  membershipId={row.original.id}
                  memberName={row.original.name}
                  currentRole={
                    row.original.role === 'admin' ? 'admin' : 'staff'
                  }
                >
                  <DropdownMenuItem onSelect={e => e.preventDefault()}>
                    <UserCog className="mr-2 h-4 w-4" />
                    Change role
                  </DropdownMenuItem>
                </ChangeRoleDialog>
              ) : null}
              {!row.original.isSelf ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => handleRemoveMember(row.original)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                {row.original.isSelf
                  ? 'Leave restaurant'
                  : 'Remove from restaurant'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }
    }
  ]

  const inviteColumns: DataTableColumnDef<InvitationRow>[] = [
    {
      accessorKey: 'email',
      header: 'Email',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">{row.original.email}</span>
          {row.original.invitedByName ? (
            <span className="text-muted-foreground text-xs">
              Invited by {row.original.invitedByName}
            </span>
          ) : null}
        </div>
      )
    },
    {
      accessorKey: 'role',
      header: 'Role',
      enableSorting: true,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal capitalize ${roleColor(row.original.role)}`}
        >
          {row.original.role}
        </Badge>
      )
    },
    {
      accessorKey: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => {
        const status =
          row.original.status === 'pending' &&
          new Date(row.original.expiresAt).getTime() <= Date.now()
            ? 'expired'
            : row.original.status
        return (
          <Badge
            variant="secondary"
            className={`border-0 font-normal capitalize ${statusColor(status)}`}
          >
            {status}
          </Badge>
        )
      }
    },
    {
      accessorKey: 'createdAt',
      header: 'Sent',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, { short: true, timeZone: timezone })
    },
    {
      accessorKey: 'expiresAt',
      header: 'Expires',
      enableSorting: false,
      cell: ({ row }) =>
        formatDate(row.original.expiresAt, { short: true, timeZone: timezone })
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const isPending = row.original.status === 'pending'
        if (!isPending) {
          return null
        }
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">Open actions</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canSendInvitations ? (
                <>
                  <DropdownMenuItem
                    onClick={() => handleResendInvite(row.original)}
                  >
                    <RefreshCcw className="mr-2 h-4 w-4" />
                    Resend invitation
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => handleCancelInvite(row.original)}
              >
                <XCircle className="mr-2 h-4 w-4" />
                Cancel invitation
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }
    }
  ]

  return (
    <div className="space-y-8">
      {!canSendInvitations ? (
        <div className="bg-muted/50 rounded-lg border p-4 text-sm">
          <p className="font-medium">Inviting is locked on a trial</p>
          <p className="text-muted-foreground mt-1">
            Open a support ticket to move to a paid plan, then invite your team
            from this page.
          </p>
        </div>
      ) : null}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-muted-foreground h-4 w-4" />
            <h2 className="text-lg font-semibold tracking-tight">
              Active members
            </h2>
          </div>
          {canSendInvitations ? (
            <InviteMemberDialog restaurantId={restaurantId}>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" />
                Invite member
              </Button>
            </InviteMemberDialog>
          ) : null}
        </div>

        <DataTable
          columns={memberColumns}
          data={memberData?.[0]}
          isLoading={membersLoading}
          totalCount={memberData?.[1]}
          enableSearch
          initialSearch={memberParams.search}
          searchPlaceholder="Search members by name or email…"
          manualPagination
          manualSorting
          pageIndex={memberParams.page - 1}
          pageSize={memberParams.limit}
          filters={memberFilters}
          activeFilters={memberParams.filters ?? {}}
          onParamsChange={({
            page,
            limit,
            sortBy,
            sortOrder,
            search,
            filters
          }) =>
            setMemberQuery({
              mPage: page,
              mLimit: limit,
              mSortBy: sortBy ?? null,
              mSortOrder: sortOrder ?? null,
              mSearch: search ?? null,
              mFilters: filters ?? null
            })
          }
        />
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <RefreshCcw className="text-muted-foreground h-4 w-4" />
          <h2 className="text-lg font-semibold tracking-tight">Invitations</h2>
        </div>

        <DataTable
          columns={inviteColumns}
          data={inviteData?.[0]}
          isLoading={invitesLoading}
          totalCount={inviteData?.[1]}
          enableSearch
          initialSearch={inviteParams.search}
          searchPlaceholder="Search invitations by email…"
          manualPagination
          manualSorting
          pageIndex={inviteParams.page - 1}
          pageSize={inviteParams.limit}
          filters={inviteFilters}
          activeFilters={inviteParams.filters ?? {}}
          onParamsChange={({
            page,
            limit,
            sortBy,
            sortOrder,
            search,
            filters
          }) =>
            setInviteQuery({
              iPage: page,
              iLimit: limit,
              iSortBy: sortBy ?? null,
              iSortOrder: sortOrder ?? null,
              iSearch: search ?? null,
              iFilters: filters ?? null
            })
          }
        />
      </section>
    </div>
  )
}
