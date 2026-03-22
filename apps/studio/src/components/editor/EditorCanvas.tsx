import { useCallback, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, GizmoHelper, GizmoViewport } from '@react-three/drei';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import { useSceneStore } from '@/stores/useSceneStore';
import { useUIStore } from '@/stores/useUIStore';
import { WallMesh } from './WallMesh';
import { WallTool } from './WallTool';
import { OpeningTool } from './OpeningTool';
import { FloorCeilingMesh } from './FloorCeilingMesh';
import { FurnitureMesh } from './FurnitureMesh';
import { EditorToolbar } from './EditorToolbar';

const GRID_SNAP = 0.25;

export function EditorCanvas() {
  const toolMode = useUIStore((s) => s.toolMode);
  const selectedObjectId = useUIStore((s) => s.selectedObjectId);
  const setSelectedObjectId = useUIStore((s) => s.setSelectedObjectId);
  const walls = useSceneStore((s) => s.walls);
  const openings = useSceneStore((s) => s.openings);
  const floors = useSceneStore((s) => s.floors);
  const ceilings = useSceneStore((s) => s.ceilings);
  const furniture = useSceneStore((s) => s.furniture);
  const ceilingHeight = useSceneStore((s) => s.ceilingHeight);
  const renderMode = useSceneStore((s) => s.renderMode);

  const controlsRef = useRef<OrbitControlsType>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerMissed = useCallback(() => {
    if (toolMode === 'select') {
      setSelectedObjectId(null);
    }
  }, [toolMode, setSelectedObjectId]);

  const enableOrbit = toolMode === 'select' && !isDragging;

  return (
    <div className="relative flex h-full flex-col">
      <EditorToolbar />
      <div className="flex-1">
        <Canvas
          camera={{ position: [8, 8, 8], fov: 50, near: 0.1, far: 200 }}
          onPointerMissed={handlePointerMissed}
          shadows
        >
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 15, 10]} intensity={0.8} castShadow />

          <OrbitControls
            ref={controlsRef}
            enabled={enableOrbit}
            makeDefault
            maxPolarAngle={Math.PI / 2.05}
          />

          <Grid
            args={[40, 40]}
            cellSize={GRID_SNAP}
            cellColor="#333333"
            sectionSize={1}
            sectionColor="#555555"
            fadeDistance={30}
            fadeStrength={1}
            infiniteGrid
          />

          {/* Existing walls */}
          {walls.map((wall) => (
            <WallMesh
              key={wall.id}
              wall={wall}
              openings={openings.filter((o) => o.wallId === wall.id)}
              isSelected={selectedObjectId === wall.id}
              renderMode={renderMode}
              onClick={() => {
                if (toolMode === 'select') {
                  setSelectedObjectId(wall.id);
                }
              }}
            />
          ))}

          {/* Floors and ceilings */}
          <FloorCeilingMesh
            walls={walls}
            floors={floors}
            ceilings={ceilings}
            ceilingHeight={ceilingHeight}
            renderMode={renderMode}
          />

          {/* Furniture */}
          {furniture.map((item) => (
            <FurnitureMesh
              key={item.id}
              item={item}
              isSelected={selectedObjectId === item.id}
              renderMode={renderMode}
              onClick={() => {
                if (toolMode === 'select') {
                  setSelectedObjectId(item.id);
                }
              }}
            />
          ))}

          {/* Wall drawing tool */}
          {toolMode === 'wall' && (
            <WallTool
              ceilingHeight={ceilingHeight}
              onDragStateChange={setIsDragging}
            />
          )}

          {/* Opening placement tool */}
          {(toolMode === 'door' || toolMode === 'window') && (
            <OpeningTool
              openingType={toolMode}
              walls={walls}
              ceilingHeight={ceilingHeight}
            />
          )}

          <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
            <GizmoViewport labelColor="white" axisHeadScale={0.8} />
          </GizmoHelper>
        </Canvas>
      </div>
    </div>
  );
}
