'use client'

import { FC } from 'react'
import { MenuData } from './types'

export const Menu: FC<{ data: MenuData }> = ({ data }) => {
  return <div>{JSON.stringify(data)}</div>
}
