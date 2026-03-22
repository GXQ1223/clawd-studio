import { useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Camera } from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { supabase } from '@/lib/supabase';

// ─── Constants ──────────────────────────────────────────────────────────────

const EXPORT_SIZE = 2048;

// ─── Exporter Buttons ───────────────────────────────────────────────────────

interface FloorPlanExporterProps {
  projectId: string | null;
  userId: string | null;
}

export function FloorPlanExporter({ projectId, userId }: FloorPlanExporterProps) {
  const walls = useSceneStore((s) => s.walls);

  const exportAsPng = useCallback(async () => {
    if (walls.length === 0) return;

    // Use hidden canvas for export
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = EXPORT_SIZE;
    exportCanvas.height = EXPORT_SIZE;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

    // Compute bounds
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const wall of walls) {
      minX = Math.min(minX, wall.start[0], wall.end[0]);
      maxX = Math.max(maxX, wall.start[0], wall.end[0]);
      minZ = Math.min(minZ, wall.start[2], wall.end[2]);
      maxZ = Math.max(maxZ, wall.start[2], wall.end[2]);
    }

    const padding = 1.5;
    const sceneWidth = maxX - minX + 2 * padding;
    const sceneHeight = maxZ - minZ + 2 * padding;
    const scale = Math.min(EXPORT_SIZE / sceneWidth, EXPORT_SIZE / sceneHeight) * 0.9;
    const offsetX = (EXPORT_SIZE - sceneWidth * scale) / 2 - (minX - padding) * scale;
    const offsetZ = (EXPORT_SIZE - sceneHeight * scale) / 2 - (minZ - padding) * scale;

    // Draw walls
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = Math.max(2, wall_thickness_px(walls[0].thickness, scale));
    ctx.lineCap = 'round';

    for (const wall of walls) {
      ctx.beginPath();
      ctx.moveTo(wall.start[0] * scale + offsetX, wall.start[2] * scale + offsetZ);
      ctx.lineTo(wall.end[0] * scale + offsetX, wall.end[2] * scale + offsetZ);
      ctx.stroke();
    }

    // Draw furniture
    const furniture = useSceneStore.getState().furniture;
    ctx.fillStyle = 'rgba(232, 168, 56, 0.5)';
    ctx.strokeStyle = '#e8a838';
    ctx.lineWidth = 1;

    for (const item of furniture) {
      const x = item.position[0] * scale + offsetX;
      const z = item.position[2] * scale + offsetZ;
      const w = item.scale[0] * scale;
      const h = item.scale[2] * scale;

      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(item.rotation[1]);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);

      // Label
      ctx.fillStyle = '#333333';
      ctx.font = `${Math.max(10, scale * 0.12)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.name, 0, 0);
      ctx.fillStyle = 'rgba(232, 168, 56, 0.5)';
      ctx.restore();
    }

    // Draw openings
    const openings = useSceneStore.getState().openings;
    for (const opening of openings) {
      const wall = walls.find((w) => w.id === opening.wallId);
      if (!wall) continue;

      const dx = wall.end[0] - wall.start[0];
      const dz = wall.end[2] - wall.start[2];
      const ox = wall.start[0] + dx * opening.position;
      const oz = wall.start[2] + dz * opening.position;

      const px = ox * scale + offsetX;
      const pz = oz * scale + offsetZ;

      if (opening.type === 'door') {
        // Door arc
        ctx.strokeStyle = '#2196F3';
        ctx.lineWidth = 1.5;
        const angle = Math.atan2(dz, dx);
        ctx.beginPath();
        ctx.arc(px, pz, opening.width * scale * 0.5, angle, angle + Math.PI / 2);
        ctx.stroke();
      } else {
        // Window — break in wall with two ticks
        ctx.strokeStyle = '#03A9F4';
        ctx.lineWidth = 2;
        const halfW = (opening.width * scale) / 2;
        const wallAngle = Math.atan2(dz, dx);
        const perpX = Math.sin(wallAngle) * 3;
        const perpZ = -Math.cos(wallAngle) * 3;
        const x1 = px - Math.cos(wallAngle) * halfW;
        const z1 = pz - Math.sin(wallAngle) * halfW;
        const x2 = px + Math.cos(wallAngle) * halfW;
        const z2 = pz + Math.sin(wallAngle) * halfW;

        ctx.beginPath();
        ctx.moveTo(x1 - perpX, z1 - perpZ);
        ctx.lineTo(x1 + perpX, z1 + perpZ);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x2 - perpX, z2 - perpZ);
        ctx.lineTo(x2 + perpX, z2 + perpZ);
        ctx.stroke();
      }
    }

    // Download locally
    const blob = await canvasToBlob(exportCanvas);
    downloadBlob(blob, `floor-plan-${Date.now()}.png`);

    // Upload to Storage if we have project context
    if (projectId && userId) {
      const filePath = `project-assets/${userId}/${projectId}/floor-plan-${Date.now()}.png`;
      await supabase.storage.from('project-assets').upload(filePath, blob, {
        contentType: 'image/png',
        upsert: true,
      });
    }
  }, [walls, projectId, userId]);

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5 text-xs"
        onClick={() => void exportAsPng()}
        disabled={walls.length === 0}
      >
        <Camera className="h-3.5 w-3.5" />
        Export Plan
      </Button>
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function wall_thickness_px(thickness: number, scale: number): number {
  return thickness * scale;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to create blob from canvas'));
      },
      'image/png',
      1.0,
    );
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
