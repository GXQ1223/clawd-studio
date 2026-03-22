import { memo } from 'react';
import { Puzzle, ToggleLeft, ToggleRight } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

// Available skills — these define the catalog of skills the system supports.
// Actual skill implementations are registered at runtime.
const SKILL_CATALOG: SkillInfo[] = [
  {
    slug: 'preference-engine',
    name: 'Preference Engine',
    description: 'Learns your taste from swipes, conversations, and references',
    defaultEnabled: true,
  },
  {
    slug: 'swipe-queue',
    name: 'Swipe Queue',
    description: 'Generates batches of designs for you to swipe through',
    defaultEnabled: true,
  },
  {
    slug: 'render-gen',
    name: 'Render Generator',
    description: 'Creates taste-conditioned photorealistic renders',
    defaultEnabled: true,
  },
  {
    slug: 'conversation-agent',
    name: 'Conversation Agent',
    description: 'Conducts interviews and extracts design preferences',
    defaultEnabled: true,
  },
  {
    slug: 'reference-analyzer',
    name: 'Reference Analyzer',
    description: 'Analyzes uploaded reference images for style signals',
    defaultEnabled: true,
  },
  {
    slug: 'floor-plan-3d',
    name: 'Floor Plan 3D',
    description: 'Exports floor plans and conditions renders',
    defaultEnabled: false,
  },
  {
    slug: 'meshy-3d',
    name: 'Meshy 3D',
    description: 'Generates 3D models from images via Meshy API',
    defaultEnabled: false,
  },
  {
    slug: 'product-sourcing',
    name: 'Product Sourcing',
    description: 'Finds real furniture and materials matching your taste',
    defaultEnabled: false,
  },
  {
    slug: 'ifc-export',
    name: 'IFC Export',
    description: 'Exports designs in IFC format for BIM workflows',
    defaultEnabled: false,
  },
];

interface SkillInfo {
  slug: string;
  name: string;
  description: string;
  defaultEnabled: boolean;
}

interface SkillManagerProps {
  enabledSlugs: string[];
  onToggle: (slug: string, enabled: boolean) => void;
  isLoading: boolean;
}

const SkillRow = memo(function SkillRow({
  skill,
  enabled,
  onToggle,
}: {
  skill: SkillInfo;
  enabled: boolean;
  onToggle: (slug: string, enabled: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="flex items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-muted/50"
      onClick={() => onToggle(skill.slug, !enabled)}
    >
      <div className="mt-0.5 shrink-0">
        {enabled ? (
          <ToggleRight className="h-5 w-5 text-primary" />
        ) : (
          <ToggleLeft className="h-5 w-5 text-muted-foreground" />
        )}
      </div>
      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{skill.name}</span>
          {skill.defaultEnabled && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              core
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {skill.description}
        </p>
      </div>
    </button>
  );
});

export const SkillManager = memo(function SkillManager({
  enabledSlugs,
  onToggle,
  isLoading,
}: SkillManagerProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Puzzle className="h-4 w-4" />
          Skills
        </div>
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-muted/50" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 p-4 pb-2 text-sm font-medium text-foreground">
        <Puzzle className="h-4 w-4" />
        Skills
        <span className="ml-auto text-xs text-muted-foreground">
          {enabledSlugs.length} active
        </span>
      </div>
      <Separator />
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-0.5 p-2">
          {SKILL_CATALOG.map((skill) => (
            <SkillRow
              key={skill.slug}
              skill={skill}
              enabled={enabledSlugs.includes(skill.slug)}
              onToggle={onToggle}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
});
