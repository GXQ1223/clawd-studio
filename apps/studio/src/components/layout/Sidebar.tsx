import { useNavigate } from 'react-router-dom'
import { Home, Settings, Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useUIStore } from '@/stores/useUIStore'
import { cn } from '@/lib/utils'

export function Sidebar() {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const navigate = useNavigate()

  return (
    <aside
      className={cn(
        'shrink-0 border-r border-border bg-background transition-all duration-200 overflow-hidden',
        sidebarOpen ? 'w-56' : 'w-0'
      )}
    >
      <div className="flex h-full w-56 flex-col p-3 gap-1">
        <Button
          variant="ghost"
          className="justify-start gap-2 text-sm"
          onClick={() => navigate('/')}
        >
          <Home className="h-4 w-4" />
          Dashboard
        </Button>
        <Button
          variant="ghost"
          className="justify-start gap-2 text-sm"
          onClick={() => navigate('/')}
        >
          <Palette className="h-4 w-4" />
          Projects
        </Button>
        <Separator className="my-2" />
        <Button
          variant="ghost"
          className="justify-start gap-2 text-sm"
          onClick={() => navigate('/')}
        >
          <Settings className="h-4 w-4" />
          Settings
        </Button>
      </div>
    </aside>
  )
}
