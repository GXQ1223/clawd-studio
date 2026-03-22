import { useCallback, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useSceneStore } from '@/stores/useSceneStore';
import { snapToGrid } from './grid-utils';

interface WallToolProps {
  ceilingHeight: number;
  onDragStateChange: (dragging: boolean) => void;
}

const WALL_THICKNESS = 0.15;

export function WallTool({ ceilingHeight, onDragStateChange }: WallToolProps) {
  const addWall = useSceneStore((s) => s.addWall);
  const [startPoint, setStartPoint] = useState<[number, number, number] | null>(null);
  const [previewEnd, setPreviewEnd] = useState<[number, number, number] | null>(null);

  const handlePointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const snapped: [number, number, number] = [
        snapToGrid(event.point.x),
        0,
        snapToGrid(event.point.z),
      ];
      setStartPoint(snapped);
      onDragStateChange(true);
    },
    [onDragStateChange],
  );

  const handlePointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!startPoint) return;
      const snapped: [number, number, number] = [
        snapToGrid(event.point.x),
        0,
        snapToGrid(event.point.z),
      ];
      setPreviewEnd(snapped);
    },
    [startPoint],
  );

  const handlePointerUp = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!startPoint) return;

      const endPoint: [number, number, number] = [
        snapToGrid(event.point.x),
        0,
        snapToGrid(event.point.z),
      ];

      const dx = endPoint[0] - startPoint[0];
      const dz = endPoint[2] - startPoint[2];
      const length = Math.sqrt(dx * dx + dz * dz);

      // Only create wall if it has meaningful length
      if (length > WALL_THICKNESS) {
        addWall({
          id: crypto.randomUUID(),
          start: startPoint,
          end: endPoint,
          height: ceilingHeight,
          thickness: WALL_THICKNESS,
        });
      }

      setStartPoint(null);
      setPreviewEnd(null);
      onDragStateChange(false);
    },
    [startPoint, ceilingHeight, addWall, onDragStateChange],
  );

  // Preview line geometry
  const previewGeometry = startPoint && previewEnd ? (() => {
    const dx = previewEnd[0] - startPoint[0];
    const dz = previewEnd[2] - startPoint[2];
    const length = Math.sqrt(dx * dx + dz * dz);
    if (length < 0.01) return null;

    const angle = Math.atan2(dz, dx);
    const geometry = new THREE.BoxGeometry(length, ceilingHeight, WALL_THICKNESS);
    const midX = (startPoint[0] + previewEnd[0]) / 2;
    const midZ = (startPoint[2] + previewEnd[2]) / 2;

    return {
      geometry,
      position: new THREE.Vector3(midX, ceilingHeight / 2, midZ),
      rotation: new THREE.Euler(0, -angle, 0),
    };
  })() : null;

  return (
    <group>
      {/* Invisible ground plane for raycasting */}
      <mesh
        position={[0, 0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        visible={false}
      >
        <planeGeometry args={[100, 100]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      {/* Start point indicator */}
      {startPoint && (
        <mesh position={[startPoint[0], 0.01, startPoint[2]]}>
          <sphereGeometry args={[0.08, 16, 16]} />
          <meshStandardMaterial color="#6d9eeb" emissive="#6d9eeb" emissiveIntensity={0.5} />
        </mesh>
      )}

      {/* Preview wall */}
      {previewGeometry && (
        <mesh
          geometry={previewGeometry.geometry}
          position={previewGeometry.position}
          rotation={previewGeometry.rotation}
        >
          <meshStandardMaterial
            color="#6d9eeb"
            transparent
            opacity={0.4}
          />
        </mesh>
      )}
    </group>
  );
}
