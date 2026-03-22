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
import { FurnitureToolScene } from './FurnitureTool';
import { setSelectedCatalogItem } from './furniture-state';
import { FurnitureCatalog } from './FurnitureCatalog';
import type { CatalogEntry } from './FurnitureCatalog';
import { FloorPlanExporter } from './FloorPlanExporter';
import { EditorToolbar } from './EditorToolbar';

const GRID_SNAP = 0.25;

interface EditorCanvasProps {
  projectId?: string | null;
  userId?: string | null;
}

export function EditorCanvas({ projectId, userId }: EditorCanvasProps) {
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
  const [catalogSelectedId, setCatalogSelectedId] = useState<string | null>(null);

  const handlePointerMissed = useCallback(() => {
    if (toolMode === 'select') {
      setSelectedObjectId(null);
    }
  }, [toolMode, setSelectedObjectId]);

  const handleCatalogSelect = useCallback((entry: CatalogEntry) => {
    setCatalogSelectedId((prev) => {
      if (prev === entry.id) {
        setSelectedCatalogItem(null);
        return null;
      }
      setSelectedCatalogItem(entry);
      return entry.id;
    });
  }, []);

  const enableOrbit = toolMode === 'select' && !isDragging;

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-between">
        <EditorToolbar />
        <div className="pr-3">
          <FloorPlanExporter projectId={projectId ?? null} userId={userId ?? null} />
        </div>
      </div>
      <div className="relative flex-1">
        {/* Furniture catalog panel (HTML overlay, outside Canvas) */}
        {toolMode === 'furniture' && (
          <FurnitureCatalog
            onSelect={handleCatalogSelect}
            selectedId={catalogSelectedId}
          />
        )}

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
              onDragStateChange={setIsDragging}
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

          {/* Furniture placement tool (3D part) */}
          {toolMode === 'furniture' && (
            <FurnitureToolScene onDragStateChange={setIsDragging} />
          )}

          <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
            <GizmoViewport labelColor="white" axisHeadScale={0.8} />
          </GizmoHelper>
        </Canvas>
      </div>
    </div>
  );
}
