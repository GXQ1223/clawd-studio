import { useMemo } from 'react';
import * as THREE from 'three';
import type { Opening, RenderMode, Wall } from '@/stores/types';

interface WallMeshProps {
  wall: Wall;
  openings: Opening[];
  isSelected: boolean;
  renderMode: RenderMode;
  onClick: () => void;
}

function createWallShape(
  wallLength: number,
  wallHeight: number,
  openings: Opening[],
): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(wallLength, 0);
  shape.lineTo(wallLength, wallHeight);
  shape.lineTo(0, wallHeight);
  shape.lineTo(0, 0);

  // Punch openings as holes
  for (const opening of openings) {
    const ox = opening.position * wallLength - opening.width / 2;
    const oy = opening.sillHeight;
    const ow = opening.width;
    const oh = opening.height;

    const hole = new THREE.Path();
    hole.moveTo(Math.max(0, ox), oy);
    hole.lineTo(Math.min(wallLength, ox + ow), oy);
    hole.lineTo(Math.min(wallLength, ox + ow), oy + oh);
    hole.lineTo(Math.max(0, ox), oy + oh);
    hole.lineTo(Math.max(0, ox), oy);
    shape.holes.push(hole);
  }

  return shape;
}

export function WallMesh({ wall, openings, isSelected, renderMode, onClick }: WallMeshProps) {
  const geometry = useMemo(() => {
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[2] - wall.start[2];
    const wallLength = Math.sqrt(dx * dx + dz * dz);

    if (wallLength < 0.01) return null;

    const shape = createWallShape(wallLength, wall.height, openings);

    const extrudeSettings: THREE.ExtrudeGeometryOptions = {
      depth: wall.thickness,
      bevelEnabled: false,
    };

    return new THREE.ExtrudeGeometry(shape, extrudeSettings);
  }, [wall, openings]);

  const { position, rotation } = useMemo(() => {
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[2] - wall.start[2];
    const angle = Math.atan2(dz, dx);

    return {
      position: new THREE.Vector3(wall.start[0], wall.start[1], wall.start[2]),
      rotation: new THREE.Euler(
        -Math.PI / 2,
        0,
        -angle,
      ),
    };
  }, [wall]);

  if (!geometry) return null;

  const color = isSelected ? '#6d9eeb' : '#cccccc';
  const wireframe = renderMode === 'wireframe';

  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial
        color={color}
        wireframe={wireframe}
        side={THREE.DoubleSide}
        transparent={isSelected}
        opacity={isSelected ? 0.85 : 1}
      />
    </mesh>
  );
}
