import { useCallback, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useSceneStore } from '@/stores/useSceneStore';
import { snapToGrid } from './grid-utils';
import { getSelectedCatalogItem } from './furniture-state';
import type { CatalogEntry } from './furniture-catalog-data';

interface FurnitureToolSceneProps {
  onDragStateChange: (dragging: boolean) => void;
}

export function FurnitureToolScene({ onDragStateChange }: FurnitureToolSceneProps) {
  const addFurniture = useSceneStore((s) => s.addFurniture);
  const [previewPos, setPreviewPos] = useState<[number, number, number] | null>(null);
  const [previewItem, setPreviewItem] = useState<CatalogEntry | null>(null);

  const handlePointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const item = getSelectedCatalogItem();
      if (!item) {
        setPreviewPos(null);
        setPreviewItem(null);
        return;
      }
      const snapped: [number, number, number] = [
        snapToGrid(event.point.x),
        0,
        snapToGrid(event.point.z),
      ];
      setPreviewPos(snapped);
      setPreviewItem(item);
    },
    [],
  );

  const handlePointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const item = getSelectedCatalogItem();
      if (!item) return;
      event.stopPropagation();
      onDragStateChange(true);

      const pos: [number, number, number] = [
        snapToGrid(event.point.x),
        item.dimensions[1] / 2,
        snapToGrid(event.point.z),
      ];

      addFurniture({
        id: crypto.randomUUID(),
        catalogId: item.id,
        name: item.name,
        position: pos,
        rotation: [0, 0, 0],
        scale: item.dimensions,
      });

      onDragStateChange(false);
    },
    [addFurniture, onDragStateChange],
  );

  return (
    <group>
      {/* Invisible ground plane for click placement */}
      <mesh
        position={[0, 0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        visible={false}
      >
        <planeGeometry args={[100, 100]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      {/* Preview ghost */}
      {previewItem && previewPos && (
        <mesh
          position={[
            previewPos[0],
            previewItem.dimensions[1] / 2,
            previewPos[2],
          ]}
          scale={previewItem.dimensions}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={previewItem.color}
            transparent
            opacity={0.4}
          />
        </mesh>
      )}
    </group>
  );
}
