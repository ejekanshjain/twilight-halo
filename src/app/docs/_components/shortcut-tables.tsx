import { ShortcutKeys } from '~/components/ui/kbd'
import { getAppNavigation } from '~/lib/app-navigation'
import { SHORTCUT_GROUPS, type ShortcutItem } from '~/lib/shortcuts'

const pages: ShortcutItem[] = getAppNavigation('', 'owner')
  .flatMap(group => group.items)
  .flatMap(item =>
    item.shortcut
      ? [{ keys: ['G', item.shortcut.toUpperCase()], label: item.title }]
      : []
  )

/** The dashboard's own shortcut list, so this page always matches it. */
export function ShortcutTables() {
  return [{ label: 'Go To', items: pages }, ...SHORTCUT_GROUPS].map(group => (
    <section key={group.label}>
      <h3>{group.label}</h3>
      <table>
        <thead>
          <tr>
            <th>Keys</th>
            <th>What happens</th>
          </tr>
        </thead>
        <tbody>
          {group.items.map(item => (
            <tr key={item.label}>
              <td>
                <ShortcutKeys keys={item.keys} or={item.or} />
              </td>
              <td>{item.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  ))
}
