import {
  MousePointer2,
  PenTool,
  DoorOpen,
  SquareStack,
  Armchair,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useUIStore } from '@/stores/useUIStore';
import { useSceneStore } from '@/stores/useSceneStore';
import { cn } from '@/lib/utils';
import type { ToolMode } from '@/stores/types';

interface ToolDef {
  mode: ToolMode;
  icon: React.ReactNode;
  label: string;
  shortcut: string;
}

const tools: ToolDef[] = [
  { mode: 'select', icon: <MousePointer2 className="h-4 w-4" />, label: 'Select', shortcut: 'V' },
  { mode: 'wall', icon: <PenTool className="h-4 w-4" />, label: 'Wall', shortcut: 'W' },
  { mode: 'door', icon: <DoorOpen className="h-4 w-4" />, label: 'Door', shortcut: 'D' },
  { mode: 'window', icon: <SquareStack className="h-4 w-4" />, label: 'Window', shortcut: 'N' },
  { mode: 'furniture', icon: <Armchair className="h-4 w-4" />, label: 'Furniture', shortcut: 'F' },
];

export function EditorToolbar() {
  const toolMode = useUIStore((s) => s.toolMode);
  const setToolMode = useUIStore((s) => s.setToolMode);
  const selectedObjectId = useUIStore((s) => s.selectedObjectId);
  const setSelectedObjectId = useUIStore((s) => s.setSelectedObjectId);
  const removeWall = useSceneStore((s) => s.removeWall);
  const removeOpening = useSceneStore((s) => s.removeOpening);
  const removeFurniture = useSceneStore((s) => s.removeFurniture);
  const walls = useSceneStore((s) => s.walls);
  const openings = useSceneStore((s) => s.openings);
  const furniture = useSceneStore((s) => s.furniture);

  function handleDelete() {
    if (!selectedObjectId) return;

    if (walls.some((w) => w.id === selectedObjectId)) {
      removeWall(selectedObjectId);
    } else if (openings.some((o) => o.id === selectedObjectId)) {
      removeOpening(selectedObjectId);
    } else if (furniture.some((f) => f.id === selectedObjectId)) {
      removeFurniture(selectedObjectId);
    }
    setSelectedObjectId(null);
  }

  return (
    <div className="flex items-center gap-1 border-b border-border bg-background/80 px-3 py-1.5">
      <TooltipProvider delayDuration={200}>
        {tools.map((tool) => (
          <Tooltip key={tool.mode}>
            <TooltipTrigger asChild>
              <Button
                variant={toolMode === tool.mode ? 'secondary' : 'ghost'}
                size="icon"
                className={cn('h-8 w-8', toolMode === tool.mode && 'ring-1 ring-primary')}
                onClick={() => setToolMode(tool.mode)}
              >
                {tool.icon}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>
                {tool.label} <kbd className="ml-1 text-xs text-muted-foreground">{tool.shortcut}</kbd>
              </p>
            </TooltipContent>
          </Tooltip>
        ))}

        <Separator orientation="vertical" className="mx-1 h-6" />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-destructive hover:bg-destructive/10"
              onClick={handleDelete}
              disabled={!selectedObjectId}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p>
              Delete <kbd className="ml-1 text-xs text-muted-foreground">Del</kbd>
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
