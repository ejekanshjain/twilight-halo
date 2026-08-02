import type { MDXComponents } from 'mdx/types'
import { Children, type ComponentProps, type ReactNode } from 'react'

function ExternalLink({ href, ...props }: ComponentProps<'a'>) {
  const isExternal = href?.startsWith('http')

  return (
    <a
      href={href}
      {...(isExternal ? { rel: 'noreferrer', target: '_blank' } : {})}
      className="text-primary decoration-primary/30 hover:decoration-primary underline underline-offset-4 transition-colors"
      {...props}
    />
  )
}

function tableChildren(children: ReactNode) {
  return Children.toArray(children).filter(
    child => typeof child !== 'string' || child.trim().length > 0
  )
}

function Table({ children, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className="mt-6 block w-full overflow-x-auto text-left text-sm"
      {...props}
    >
      {tableChildren(children)}
    </table>
  )
}

function TableHead({ children, ...props }: ComponentProps<'thead'>) {
  return <thead {...props}>{tableChildren(children)}</thead>
}

function TableBody({ children, ...props }: ComponentProps<'tbody'>) {
  return <tbody {...props}>{tableChildren(children)}</tbody>
}

function TableRow({ children, ...props }: ComponentProps<'tr'>) {
  return <tr {...props}>{tableChildren(children)}</tr>
}

const components: MDXComponents = {
  h1: props => (
    <h1
      className="text-foreground mt-0 scroll-mt-24 text-4xl font-bold tracking-tight sm:text-5xl"
      {...props}
    />
  ),
  h2: props => (
    <h2
      className="text-foreground mt-12 scroll-mt-24 text-2xl font-semibold tracking-tight"
      {...props}
    />
  ),
  h3: props => (
    <h3
      className="text-foreground mt-8 scroll-mt-24 text-xl font-semibold tracking-tight"
      {...props}
    />
  ),
  p: props => <p className="text-muted-foreground mt-5 leading-7" {...props} />,
  a: ExternalLink,
  ul: props => (
    <ul
      className="text-muted-foreground mt-5 list-disc space-y-2 pl-6"
      {...props}
    />
  ),
  ol: props => (
    <ol
      className="text-muted-foreground mt-5 list-decimal space-y-2 pl-6"
      {...props}
    />
  ),
  li: props => <li className="pl-1 leading-7" {...props} />,
  code: props => (
    <code
      className="bg-muted text-foreground rounded px-1.5 py-0.5 font-mono text-[0.9em]"
      {...props}
    />
  ),
  pre: props => (
    <pre
      className="bg-muted mt-5 overflow-x-auto rounded-xl border p-4 text-sm leading-6"
      {...props}
    />
  ),
  blockquote: props => (
    <blockquote
      className="text-muted-foreground border-primary mt-6 border-l-2 pl-4 italic"
      {...props}
    />
  ),
  table: Table,
  thead: TableHead,
  tbody: TableBody,
  tr: TableRow,
  th: props => <th className="border-b p-3 font-semibold" {...props} />,
  td: props => <td className="text-muted-foreground border-b p-3" {...props} />
}

export function useMDXComponents(): MDXComponents {
  return components
}
