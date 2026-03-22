import { useCallback, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useSceneStore } from '@/stores/useSceneStore';
import type { Wall } from '@/stores/types';

interface OpeningToolProps {
  openingType: 'door' | 'window';
  walls: Wall[];
  ceilingHeight: number;
}

const DEFAULTS = {
  door: { width: 0.9, height: 2.1, sillHeight: 0 },
  window: { width: 1.2, height: 1.2, sillHeight: 0.9 },
} as const;

function getWallLength(wall: Wall): number {
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[2] - wall.start[2];
  return Math.sqrt(dx * dx + dz * dz);
}

function projectPointOnWall(point: THREE.Vector3, wall: Wall): number {
  const sx = wall.start[0];
  const sz = wall.start[2];
  const ex = wall.end[0];
  const ez = wall.end[2];
  const dx = ex - sx;
  const dz = ez - sz;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 0.0001) return 0.5;
  const t = ((point.x - sx) * dx + (point.z - sz) * dz) / lengthSq;
  return Math.max(0.05, Math.min(0.95, t));
}

export function OpeningTool({ openingType, walls, ceilingHeight }: OpeningToolProps) {
  const addOpening = useSceneStore((s) => s.addOpening);
  const [hoveredWall, setHoveredWall] = useState<string | null>(null);
  const [hoverPosition, setHoverPosition] = useState(0.5);

  const defaults = DEFAULTS[openingType];

  // Build wall collision meshes
  const wallMeshes = useMemo(() => {
    return walls.map((wall) => {
      const dx = wall.end[0] - wall.start[0];
      const dz = wall.end[2] - wall.start[2];
      const length = Math.sqrt(dx * dx + dz * dz);
      const angle = Math.atan2(dz, dx);
      const midX = (wall.start[0] + wall.end[0]) / 2;
      const midZ = (wall.start[2] + wall.end[2]) / 2;

      return {
        wall,
        length,
        position: new THREE.Vector3(midX, ceilingHeight / 2, midZ),
        rotation: new THREE.Euler(0, -angle, 0),
      };
    });
  }, [walls, ceilingHeight]);

  const handleWallHover = useCallback(
    (wallId: string, event: ThreeEvent<PointerEvent>) => {
      const wall = walls.find((w) => w.id === wallId);
      if (!wall) return;
      setHoveredWall(wallId);
      setHoverPosition(projectPointOnWall(event.point, wall));
    },
    [walls],
  );

  const handleWallClick = useCallback(
    (wallId: string, event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      const wall = walls.find((w) => w.id === wallId);
      if (!wall) return;

      const wallLength = getWallLength(wall);
      const t = projectPointOnWall(event.point, wall);

      // Check if opening fits on wall
      if (defaults.width > wallLength * 0.9) return;

      addOpening({
        id: crypto.randomUUID(),
        wallId,
        type: openingType,
        position: t,
        width: defaults.width,
        height: defaults.height,
        sillHeight: defaults.sillHeight,
      });
    },
    [walls, openingType, defaults, addOpening],
  );

  // Preview of opening on hovered wall
  const previewOpening = useMemo(() => {
    if (!hoveredWall) return null;
    const wall = walls.find((w) => w.id === hoveredWall);
    if (!wall) return null;

    const sx = wall.start[0];
    const sz = wall.start[2];
    const ex = wall.end[0];
    const ez = wall.end[2];

    const px = sx + (ex - sx) * hoverPosition;
    const pz = sz + (ez - sz) * hoverPosition;
    const py = defaults.sillHeight + defaults.height / 2;

    const dx = ex - sx;
    const dz = ez - sz;
    const angle = Math.atan2(dz, dx);

    return {
      position: new THREE.Vector3(px, py, pz),
      rotation: new THREE.Euler(0, -angle, 0),
    };
  }, [hoveredWall, hoverPosition, walls, defaults]);

  return (
    <group>
      {/* Invisible wall hit-test meshes for opening placement */}
      {wallMeshes.map(({ wall, length, position, rotation }) => (
        <mesh
          key={`opening-hitbox-${wall.id}`}
          position={position}
          rotation={rotation}
          onPointerMove={(e) => {
            e.stopPropagation();
            handleWallHover(wall.id, e);
          }}
          onPointerLeave={() => setHoveredWall(null)}
          onClick={(e) => handleWallClick(wall.id, e)}
          visible={false}
        >
          <boxGeometry args={[length, wall.height, wall.thickness * 3]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      ))}

      {/* Opening preview */}
      {previewOpening && (
        <mesh
          position={previewOpening.position}
          rotation={previewOpening.rotation}
        >
          <boxGeometry args={[defaults.width, defaults.height, 0.2]} />
          <meshStandardMaterial
            color={openingType === 'door' ? '#e8a838' : '#38b2e8'}
            transparent
            opacity={0.5}
          />
        </mesh>
      )}
    </group>
  );
}
