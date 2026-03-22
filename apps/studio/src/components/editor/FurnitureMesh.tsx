import * as THREE from 'three';
import type { FurnitureItem, RenderMode } from '@/stores/types';

interface FurnitureMeshProps {
  item: FurnitureItem;
  isSelected: boolean;
  renderMode: RenderMode;
  onClick: () => void;
}

/**
 * Renders a placeholder box for furniture items.
 * In future iterations this will load actual 3D models (GLB/GLTF).
 */
export function FurnitureMesh({ item, isSelected, renderMode, onClick }: FurnitureMeshProps) {
  const wireframe = renderMode === 'wireframe';

  return (
    <mesh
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
        color={isSelected ? '#6d9eeb' : '#e8a838'}
        wireframe={wireframe}
        transparent={isSelected}
        opacity={isSelected ? 0.85 : 0.9}
      />
      {/* Label */}
      {isSelected && (
        <lineSegments>
          <edgesGeometry args={[new THREE.BoxGeometry(1.02, 1.02, 1.02)]} />
          <lineBasicMaterial color="#6d9eeb" />
        </lineSegments>
      )}
    </mesh>
  );
}
