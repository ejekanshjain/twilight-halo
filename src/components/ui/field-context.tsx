'use client'

import * as React from 'react'

type FieldContextValue = {
  id: string
}

const FieldContext = React.createContext<FieldContextValue | null>(null)

function FieldProvider({
  id,
  children
}: {
  id: string
  children: React.ReactNode
}) {
  const value = React.useMemo(() => ({ id }), [id])
  return <FieldContext.Provider value={value}>{children}</FieldContext.Provider>
}

/** Id shared by a Field's label and control. Explicit ids still win. */
function useFieldControlId(explicitId?: string) {
  const field = React.useContext(FieldContext)
  return explicitId ?? field?.id
}

export { FieldProvider, useFieldControlId }
