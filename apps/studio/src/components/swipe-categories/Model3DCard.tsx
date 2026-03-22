import { memo, useRef, useCallback, useEffect, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, useGLTF, Center, Environment } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CategoryCardProps } from './types';
import type { Model3DInteractionData } from './model3d-interaction';
import { setModel3DInteractionData, clearModel3DInteractionData } from './model3d-interaction';

interface ModelViewerProps {
  modelUrl: string;
  onInteractionUpdate: (data: Model3DInteractionData) => void;
}

function ModelScene({ modelUrl, onInteractionUpdate }: ModelViewerProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const mountTimeRef = useRef(0);
  const rotationCountRef = useRef(0);
  const lastAzimuthRef = useRef(0);

  useEffect(() => {
    mountTimeRef.current = Date.now();
  }, []);

  const handleControlChange = useCallback(() => {
    if (!controlsRef.current) return;

    const azimuth = controlsRef.current.getAzimuthalAngle();
    const polar = controlsRef.current.getPolarAngle();
    const distance = controlsRef.current.getDistance();

    // Count significant rotation changes
    if (Math.abs(azimuth - lastAzimuthRef.current) > 0.3) {
      rotationCountRef.current += 1;
      lastAzimuthRef.current = azimuth;
    }

    onInteractionUpdate({
      rotationAngles: { azimuth, polar },
      zoomLevel: distance,
      interactionTimeMs: Date.now() - mountTimeRef.current,
      rotationCount: rotationCountRef.current,
    });
  }, [onInteractionUpdate]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />
      <Environment preset="apartment" />
      <Suspense fallback={null}>
        <ModelMesh url={modelUrl} />
      </Suspense>
      <OrbitControls
        ref={controlsRef}
        onChange={handleControlChange}
        enablePan={false}
        minDistance={1}
        maxDistance={10}
        makeDefault
      />
    </>
  );
}

function ModelMesh({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return (
    <Center>
      <primitive object={scene.clone()} />
    </Center>
  );
}

function FallbackImage({ imageUrl, prompt }: { imageUrl: string; prompt: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-muted/30">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={prompt}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
            <line x1="12" y1="22.08" x2="12" y2="12" />
          </svg>
          <span className="text-xs">3D Model</span>
        </div>
      )}
    </div>
  );
}

function Model3DCardInner({ item }: CategoryCardProps) {
  const interactionRef = useRef<Model3DInteractionData>({
    rotationAngles: { azimuth: 0, polar: 0 },
    zoomLevel: 5,
    interactionTimeMs: 0,
    rotationCount: 0,
  });

  const handleInteractionUpdate = useCallback((data: Model3DInteractionData) => {
    interactionRef.current = data;
    setModel3DInteractionData(data);
  }, []);

  // Reset interaction data on mount
  useEffect(() => {
    clearModel3DInteractionData();
    return () => {
      clearModel3DInteractionData();
    };
  }, [item.id]);

  const hasModel = Boolean(item.modelUrl);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* 3D viewport or fallback */}
      <div
        className="flex-1 overflow-hidden"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerMove={(e) => e.stopPropagation()}
      >
        {hasModel ? (
          <Canvas
            camera={{ position: [3, 2, 3], fov: 45 }}
            style={{ touchAction: 'none' }}
          >
            <ModelScene
              modelUrl={item.modelUrl!}
              onInteractionUpdate={handleInteractionUpdate}
            />
          </Canvas>
        ) : (
          <FallbackImage imageUrl={item.imageUrl} prompt={item.prompt} />
        )}
      </div>

      {/* Info bar */}
      <div className="flex items-center justify-between bg-muted/50 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-muted-foreground"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
          <span className="text-[11px] text-muted-foreground">
            3D Model
          </span>
        </div>
        {hasModel && (
          <span className="text-[10px] text-muted-foreground/60">
            Drag to rotate
          </span>
        )}
      </div>
    </div>
  );
}

export const Model3DCard = memo(Model3DCardInner);
