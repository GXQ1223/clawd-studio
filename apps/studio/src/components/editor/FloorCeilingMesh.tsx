import { useMemo } from 'react';
import * as THREE from 'three';
import { Earcut } from 'three/src/extras/Earcut.js';
import type { Ceiling, Floor, RenderMode, Wall } from '@/stores/types';

interface FloorCeilingMeshProps {
  walls: Wall[];
  floors: Floor[];
  ceilings: Ceiling[];
  ceilingHeight: number;
  renderMode: RenderMode;
}

interface Point2D {
  x: number;
  z: number;
}

/**
 * Detect closed loops from walls by building a graph of connected endpoints
 * and finding cycles. Returns arrays of 2D points representing closed polygons.
 */
function detectClosedLoops(walls: Wall[]): Point2D[][] {
  if (walls.length < 3) return [];

  const EPSILON = 0.15; // snap tolerance

  // Build adjacency graph using wall endpoints
  interface Node {
    x: number;
    z: number;
    neighbors: number[];
    wallIds: string[];
  }

  const nodes: Node[] = [];

  function findOrCreateNode(x: number, z: number): number {
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - x;
      const dz = nodes[i].z - z;
      if (Math.sqrt(dx * dx + dz * dz) < EPSILON) {
        return i;
      }
    }
    nodes.push({ x, z, neighbors: [], wallIds: [] });
    return nodes.length - 1;
  }

  for (const wall of walls) {
    const startIdx = findOrCreateNode(wall.start[0], wall.start[2]);
    const endIdx = findOrCreateNode(wall.end[0], wall.end[2]);

    if (startIdx !== endIdx) {
      if (!nodes[startIdx].neighbors.includes(endIdx)) {
        nodes[startIdx].neighbors.push(endIdx);
        nodes[startIdx].wallIds.push(wall.id);
      }
      if (!nodes[endIdx].neighbors.includes(startIdx)) {
        nodes[endIdx].neighbors.push(startIdx);
        nodes[endIdx].wallIds.push(wall.id);
      }
    }
  }

  // Find simple cycles using DFS
  const loops: Point2D[][] = [];
  const visited = new Set<string>();

  function dfs(current: number, start: number, path: number[], depth: number): boolean {
    if (depth > 20) return false; // limit depth
    if (path.length > 3 && current === start) {
      // Found a closed loop
      const loop = path.map((idx) => ({ x: nodes[idx].x, z: nodes[idx].z }));
      // Check if this is a duplicate (same set of node indices)
      const key = [...path].sort().join(',');
      if (!visited.has(key)) {
        visited.add(key);
        loops.push(loop);
      }
      return true;
    }

    for (const neighbor of nodes[current].neighbors) {
      // Don't revisit unless it's the start (closing the loop) and we have enough vertices
      if (neighbor === start && path.length >= 3) {
        const key = [...path].sort().join(',');
        if (!visited.has(key)) {
          visited.add(key);
          const loop = path.map((idx) => ({ x: nodes[idx].x, z: nodes[idx].z }));
          loops.push(loop);
        }
      } else if (!path.includes(neighbor)) {
        dfs(neighbor, start, [...path, neighbor], depth + 1);
      }
    }

    return false;
  }

  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].neighbors.length >= 2) {
      dfs(i, i, [i], 0);
    }
  }

  return loops;
}

function createFloorGeometry(points: Point2D[]): THREE.BufferGeometry | null {
  if (points.length < 3) return null;

  const vertices: number[] = [];

  for (const p of points) {
    vertices.push(p.x, p.z);
  }

  // Triangulate using Earcut
  const triangles = Earcut.triangulate(vertices, undefined, 2);
  if (triangles.length === 0) return null;

  // Build 3D geometry
  const positions: number[] = [];
  for (const p of points) {
    positions.push(p.x, 0, p.z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();

  return geometry;
}

export function FloorCeilingMesh({
  walls,
  floors,
  ceilings,
  ceilingHeight,
  renderMode,
}: FloorCeilingMeshProps) {
  // Auto-detect closed wall loops for floor/ceiling generation
  const autoLoops = useMemo(() => detectClosedLoops(walls), [walls]);
  const wireframe = renderMode === 'wireframe';

  // Combine explicit floors with auto-detected loops
  const floorGeometries = useMemo(() => {
    const geoms: { geometry: THREE.BufferGeometry; elevation: number }[] = [];

    // Auto-detected loops
    for (const loop of autoLoops) {
      const geom = createFloorGeometry(loop);
      if (geom) geoms.push({ geometry: geom, elevation: 0 });
    }

    // Explicit floors from store
    for (const floor of floors) {
      const points = floor.vertices.map(([x, z]) => ({ x, z }));
      const geom = createFloorGeometry(points);
      if (geom) geoms.push({ geometry: geom, elevation: floor.elevation });
    }

    return geoms;
  }, [autoLoops, floors]);

  const ceilingGeometries = useMemo(() => {
    const geoms: { geometry: THREE.BufferGeometry; elevation: number }[] = [];

    // Auto-detected loops at ceiling height
    for (const loop of autoLoops) {
      const geom = createFloorGeometry(loop);
      if (geom) geoms.push({ geometry: geom, elevation: ceilingHeight });
    }

    // Explicit ceilings from store
    for (const ceiling of ceilings) {
      const points = ceiling.vertices.map(([x, z]) => ({ x, z }));
      const geom = createFloorGeometry(points);
      if (geom) geoms.push({ geometry: geom, elevation: ceiling.elevation });
    }

    return geoms;
  }, [autoLoops, ceilings, ceilingHeight]);

  return (
    <group>
      {/* Floors */}
      {floorGeometries.map((item, i) => (
        <mesh
          key={`floor-${i}`}
          geometry={item.geometry}
          position={[0, item.elevation + 0.001, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            color="#8B7355"
            wireframe={wireframe}
            side={THREE.DoubleSide}
            opacity={0.7}
            transparent
          />
        </mesh>
      ))}

      {/* Ceilings */}
      {ceilingGeometries.map((item, i) => (
        <mesh
          key={`ceiling-${i}`}
          geometry={item.geometry}
          position={[0, item.elevation, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            color="#f5f5f5"
            wireframe={wireframe}
            side={THREE.DoubleSide}
            opacity={0.3}
            transparent
          />
        </mesh>
      ))}
    </group>
  );
}
