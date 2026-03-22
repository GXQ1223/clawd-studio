import { useState, useCallback } from 'react';
import * as THREE from 'three';
import { TransformControls } from '@react-three/drei';
import { useSceneStore } from '@/stores/useSceneStore';
import type { FurnitureItem, RenderMode } from '@/stores/types';

interface FurnitureMeshProps {
  item: FurnitureItem;
  isSelected: boolean;
  renderMode: RenderMode;
  onClick: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export function FurnitureMesh({
  item,
  isSelected,
  renderMode,
  onClick,
  onDragStateChange,
}: FurnitureMeshProps) {
  const wireframe = renderMode === 'wireframe';
  const [meshObj, setMeshObj] = useState<THREE.Mesh | null>(null);
  const updateFurniture = useSceneStore((s) => s.updateFurniture);

  const handleTransformChange = useCallback(() => {
    if (!meshObj) return;
    updateFurniture(item.id, {
      position: [meshObj.position.x, meshObj.position.y, meshObj.position.z],
      rotation: [meshObj.rotation.x, meshObj.rotation.y, meshObj.rotation.z],
      scale: [meshObj.scale.x, meshObj.scale.y, meshObj.scale.z],
    });
  }, [item.id, updateFurniture, meshObj]);

  const handleDraggingChanged = useCallback(
    (event: { value: boolean }) => {
      onDragStateChange?.(event.value);
    },
    [onDragStateChange],
  );

  const catalogColor = CATALOG_COLORS[item.catalogId] ?? '#e8a838';

  return (
    <group>
      <mesh
        ref={setMeshObj}
        position={item.position}
        rotation={new THREE.Euler(...item.rotation)}
        scale={item.scale}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={isSelected ? '#6d9eeb' : catalogColor}
          wireframe={wireframe}
          transparent={isSelected}
          opacity={isSelected ? 0.85 : 0.9}
        />
        {isSelected && (
          <lineSegments>
            <edgesGeometry args={[new THREE.BoxGeometry(1.02, 1.02, 1.02)]} />
            <lineBasicMaterial color="#6d9eeb" />
          </lineSegments>
        )}
      </mesh>

      {isSelected && meshObj && (
        <TransformControls
          object={meshObj}
          mode="translate"
          translationSnap={0.25}
          rotationSnap={Math.PI / 12}
          onMouseDown={() => onDragStateChange?.(true)}
          onMouseUp={() => onDragStateChange?.(false)}
          onObjectChange={handleTransformChange}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          {...({ 'dragging-changed': handleDraggingChanged } as any)}
        />
      )}
    </group>
  );
}

// Map catalog IDs to colors for visual differentiation
const CATALOG_COLORS: Record<string, string> = {
  'sofa-3seat': '#8B7355',
  armchair: '#8B7355',
  'dining-chair': '#A0522D',
  'office-chair': '#333333',
  stool: '#333333',
  'dining-table': '#A0522D',
  'coffee-table': '#8B7355',
  desk: '#8B7355',
  'side-table': '#A0522D',
  console: '#A0522D',
  bookshelf: '#8B7355',
  wardrobe: '#A0522D',
  'tv-stand': '#333333',
  dresser: '#8B7355',
  'floor-lamp': '#DAA520',
  'table-lamp': '#DAA520',
  'queen-bed': '#F5F5DC',
  'single-bed': '#F5F5DC',
  'king-bed': '#F5F5DC',
  'kitchen-island': '#DCDCDC',
  fridge: '#C0C0C0',
  bathtub: '#F5F5F5',
  vanity: '#F5F5F5',
  'rug-rect': '#8B4513',
  'plant-pot': '#228B22',
};
