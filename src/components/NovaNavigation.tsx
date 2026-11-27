import { useSyncExternalStore } from 'react'
import { Menu } from 'lucide-react'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { TopNav, TopNavItem } from '@astryxdesign/core/TopNav'
import type { LucideIcon } from 'lucide-react'
import { FestivalMotion, type FestivalBackgroundControls } from './FestivalSky.tsx'

const media = window.matchMedia('(min-width: 760px)')
function subscribe(listener: () => void) {
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

export function NovaNavigation<Page extends string>({ destinations, page, disabled, navigate, background }: {
  destinations: readonly { id: Page; label: string; icon: LucideIcon }[]; page: Page; disabled: boolean; navigate: (page: Page) => void
  background?: FestivalBackgroundControls
}) {
  const desktop = useSyncExternalStore(subscribe, () => media.matches)
  return <TopNav className="nova-navigation" label="Navegación principal" heading={<div className="nova-brand">
    <img src="/aura-en-orbita-v5-marca.png" alt="" width={52} height={52}/><strong>AuraPads</strong>
  </div>} endContent={(background || !desktop) && <div className="nova-navigation-actions">
    {!desktop && <DropdownMenu button={{ label: 'Menú principal', icon: <Menu size={17}/>,
      variant: 'secondary', className: 'nova-menu-toggle', isDisabled: disabled }}
      items={destinations.map(({ id, label, icon: Icon }) => ({ label, icon: <Icon size={16}/>, onClick: () => navigate(id) }))}
      hasChevron={false}/>}
    {background && <FestivalMotion {...background} compact={!desktop} disabled={disabled}/>}
  </div>}>
    {desktop && destinations.map(({ id, label, icon: Icon }) => <TopNavItem key={id} label={label} icon={<Icon size={18}/>}
      isSelected={page === id} href={'#' + id} aria-current={page === id ? 'page' : undefined} aria-disabled={disabled}
      onClick={event => { event.preventDefault(); if (!disabled) navigate(id) }}/>)}
  </TopNav>
}
