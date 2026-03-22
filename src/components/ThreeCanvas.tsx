import React, { useRef, useState, useCallback, useImperativeHandle, forwardRef, Suspense, useMemo } from 'react';
import { Canvas, useFrame, ThreeEvent, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Grid, Environment, ContactShadows, TransformControls, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { ZoomIn, ZoomOut, RotateCcw, Box, Square, Circle, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, RotateCw, Sun, Lightbulb, Zap, Settings2, X, Layers } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

import { ToolType, SymmetryAxis } from './SculptingTools';

export interface SculptureElement {
  id: string;
  position: [number, number, number];
  scale: [number, number, number];
  rotation: [number, number, number];
  color: string;
  roughness: number;
  metalness: number;
  type: 'sphere' | 'box';
  textureUrl?: string;
  textureTiling?: number;
  symmetryPairId?: string;
}

interface ThreeCanvasProps {
  elements: SculptureElement[];
  onAddElement: (position: [number, number, number]) => void;
  onUpdateElement: (id: string, updates: Partial<SculptureElement>) => void;
  onRemoveElement: (id: string) => void;
  recordHistory: () => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  tool: ToolType;
  activeColor: string;
  activeRoughness: number;
  activeMetalness: number;
  activeTexture: string | null;
  activeTextureTiling: number;
  brushSize: number;
  brushFalloff: number;
  symmetryEnabled: boolean;
  symmetryAxis: SymmetryAxis;
  snappingEnabled: boolean;
  wireframe: boolean;
  setWireframe: (wireframe: boolean) => void;
}

export interface ThreeCanvasRef {
  captureThumbnail: () => string;
}

const Element: React.FC<{
  element: SculptureElement;
  isSelected: boolean;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (e: ThreeEvent<PointerEvent>) => void;
  wireframe: boolean;
}> = ({ element, isSelected, onClick, onPointerMove, onPointerDown, onPointerUp, wireframe }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  
  // Load texture if available
  const texture = element.textureUrl ? useTexture(element.textureUrl) : null;
  
  useMemo(() => {
    if (texture) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      const tiling = element.textureTiling || 1;
      texture.repeat.set(tiling, tiling);
      texture.needsUpdate = true;
    }
  }, [texture, element.textureTiling]);

  return (
    <mesh
      ref={meshRef}
      position={element.position}
      scale={element.scale}
      rotation={element.rotation}
      onClick={onClick}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      castShadow
      receiveShadow
      userData={{ id: element.id }}
    >
      {element.type === 'sphere' ? (
        <sphereGeometry args={[1, 32, 32]} />
      ) : (
        <boxGeometry args={[1.5, 1.5, 1.5]} />
      )}
      <meshStandardMaterial 
        color={element.color} 
        roughness={element.roughness} 
        metalness={element.metalness}
        map={texture}
        wireframe={wireframe}
        emissive={isSelected ? element.color : 'black'}
        emissiveIntensity={isSelected ? 0.5 : 0}
      />
    </mesh>
  );
};

// Helper component to access gl context
const CaptureHelper = forwardRef((props, ref) => {
  const { gl, scene, camera } = useThree();
  
  useImperativeHandle(ref, () => ({
    capture: () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    }
  }));

  return null;
});

export const ThreeCanvas = forwardRef<ThreeCanvasRef, ThreeCanvasProps>(({
  elements,
  onAddElement,
  onUpdateElement,
  onRemoveElement,
  recordHistory,
  selectedId,
  setSelectedId,
  tool,
  activeColor,
  activeRoughness,
  activeMetalness,
  activeTexture,
  activeTextureTiling,
  brushSize,
  brushFalloff,
  symmetryEnabled,
  symmetryAxis,
  snappingEnabled,
  wireframe,
  setWireframe
}, ref) => {
  const [hoveredPos, setHoveredPos] = useState<[number, number, number] | null>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);
  const controlsRef = useRef<any>(null);
  const captureRef = useRef<any>(null);
  const lastBrushPos = useRef<THREE.Vector3 | null>(null);
  const stretchingInfo = useRef<{ id: string; initialY: number; initialScaleY: number } | null>(null);
  const movingInfo = useRef<{ id: string; offset: THREE.Vector3 } | null>(null);
  const rotatingInfo = useRef<{ id: string; initialX: number; initialRotationY: number } | null>(null);
  const extrudingInfo = useRef<{ id: string; normal: THREE.Vector3; initialPos: THREE.Vector3; initialScale: THREE.Vector3; startPoint: THREE.Vector3 } | null>(null);
  const elementsGroupRef = useRef<THREE.Group>(null);

  const getSnappedPoint = (event: ThreeEvent<any>): [number, number, number] => {
    if (!snappingEnabled || !event.face) return [event.point.x, event.point.y, event.point.z];

    const mesh = event.object as THREE.Mesh;
    const geometry = mesh.geometry;
    const point = event.point.clone();
    
    // Convert point to local space
    const localPoint = mesh.worldToLocal(point.clone());
    
    let bestPoint = localPoint.clone();
    let minDistance = Infinity;
    const snapThreshold = 0.3; // Snap distance in local units

    // 1. Snap to Vertices
    const positionAttribute = geometry.getAttribute('position');
    if (positionAttribute) {
      const vertex = new THREE.Vector3();
      for (let i = 0; i < positionAttribute.count; i++) {
        vertex.fromBufferAttribute(positionAttribute, i);
        const dist = localPoint.distanceTo(vertex);
        if (dist < minDistance && dist < snapThreshold) {
          minDistance = dist;
          bestPoint.copy(vertex);
        }
      }
    }

    // 2. Snap to Edges (if not snapped to vertex)
    if (minDistance === Infinity) {
      // For simplicity, we can snap to the center of the face or midpoints of edges
      // But usually vertex snapping is the most important for precision.
      // We'll stick to vertex snapping for now as it's the most common "precision" request.
    }

    // Convert back to world space
    const worldSnapped = mesh.localToWorld(bestPoint.clone());
    return [worldSnapped.x, worldSnapped.y, worldSnapped.z];
  };

  const [lightSettings, setLightSettings] = useState({
    ambientIntensity: 0.5,
    ambientColor: '#ffffff',
    spotIntensity: 1,
    spotColor: '#ffffff',
    spotPosition: [10, 10, 10] as [number, number, number],
    spotCastShadow: true,
    pointIntensity: 0.5,
    pointColor: '#ffffff',
    pointPosition: [-10, -10, -10] as [number, number, number],
    envIntensity: 1,
    envPreset: 'city' as any,
  });
  const [isLightPanelOpen, setIsLightPanelOpen] = useState(false);

  useImperativeHandle(ref, () => ({
    captureThumbnail: () => {
      if (captureRef.current) {
        return captureRef.current.capture();
      }
      return '';
    }
  }));

  const handlePlaneClick = (e: ThreeEvent<MouseEvent>) => {
    if (tool === 'add') {
      recordHistory();
      let pos: [number, number, number] = [e.point.x, e.point.y, e.point.z];
      
      if (snappingEnabled) {
        // Snapping is already handled by hoveredPos if we are over an element
        // But if we click the plane, we use the plane point.
        // If we want to snap to vertices/edges, we'd need a more complex search.
        // For now, snapping means "sticking to the surface" of other objects.
      }
      
      onAddElement(pos);
    } else {
      setSelectedId(null);
    }
  };

  const handleElementClick = (e: ThreeEvent<MouseEvent>, id: string) => {
    e.stopPropagation();
    const element = elements.find(el => el.id === id);
    if (!element) return;

    if (tool === 'add') {
      recordHistory();
      onAddElement(getSnappedPoint(e));
      return;
    }

    if (tool === 'delete') {
      recordHistory();
      onRemoveElement(id);
    } else if (tool === 'color') {
      recordHistory();
      onUpdateElement(id, { 
        color: activeColor,
        roughness: activeRoughness,
        metalness: activeMetalness
      });
    } else if (tool === 'texture') {
      recordHistory();
      onUpdateElement(id, {
        textureUrl: activeTexture || undefined,
        textureTiling: activeTextureTiling
      });
    } else if (tool === 'brush') {
      // Handled by onPointerDown/Move
      return;
    } else if (tool === 'inflate') {
      recordHistory();
      const newScale: [number, number, number] = [
        element.scale[0] * 1.2,
        element.scale[1] * 1.2,
        element.scale[2] * 1.2
      ];
      onUpdateElement(id, { scale: newScale });
    } else if (tool === 'deflate') {
      recordHistory();
      const newScale: [number, number, number] = [
        element.scale[0] * 0.8,
        element.scale[1] * 0.8,
        element.scale[2] * 0.8
      ];
      onUpdateElement(id, { scale: newScale });
    } else if (tool === 'flatten') {
      recordHistory();
      const newScale: [number, number, number] = [
        element.scale[0],
        element.scale[1] * 0.5,
        element.scale[2]
      ];
      onUpdateElement(id, { scale: newScale });
    } else if (tool === 'extrude') {
      // Handled by pointer down/move for "pulling"
      return;
    } else {
      setSelectedId(id);
    }
  };

  const setCameraView = (view: 'front' | 'top' | 'side' | 'iso') => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = controls.object;
    
    controls.target.set(0, 0, 0);
    
    switch (view) {
      case 'front':
        camera.position.set(0, 0, 15);
        break;
      case 'top':
        camera.position.set(0, 15, 0);
        break;
      case 'side':
        camera.position.set(15, 0, 0);
        break;
      case 'iso':
        camera.position.set(10, 10, 10);
        break;
    }
    controls.update();
  };

  const handleZoom = (delta: number) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = controls.object;
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    camera.position.addScaledVector(direction, delta);
    controls.update();
  };

  const handleRotate = (angle: number) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    controls.rotateLeft(angle);
    controls.update();
  };

  const handlePan = (x: number, y: number) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = controls.object;
    const offset = new THREE.Vector3(x, y, 0);
    offset.applyQuaternion(camera.quaternion);
    camera.position.add(offset);
    controls.target.add(offset);
    controls.update();
  };

  return (
    <div className="w-full h-full bg-zinc-950 relative group">
      <Canvas shadows dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }}>
        <PerspectiveCamera makeDefault position={[10, 10, 10]} fov={50} />
        <OrbitControls 
          ref={controlsRef}
          makeDefault 
          enableDamping 
          dampingFactor={0.05} 
          enabled={!isDraggingGizmo}
        />
        
        <ambientLight intensity={lightSettings.ambientIntensity} color={lightSettings.ambientColor} />
        <spotLight 
          position={lightSettings.spotPosition} 
          angle={0.15} 
          penumbra={1} 
          intensity={lightSettings.spotIntensity} 
          color={lightSettings.spotColor}
          castShadow={lightSettings.spotCastShadow}
        />
        <pointLight 
          position={lightSettings.pointPosition} 
          intensity={lightSettings.pointIntensity} 
          color={lightSettings.pointColor}
        />
        
        <Environment preset={lightSettings.envPreset} environmentIntensity={lightSettings.envIntensity} />

        {symmetryEnabled && (
          <mesh rotation={symmetryAxis === 'x' ? [0, Math.PI / 2, 0] : symmetryAxis === 'y' ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
            <planeGeometry args={[20, 20]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.05} side={THREE.DoubleSide} />
            <Grid infiniteGrid fadeDistance={20} fadeStrength={1} cellSize={0.5} sectionSize={0} sectionColor="#ffffff" cellColor="#ffffff" />
          </mesh>
        )}

        <Grid 
          infiniteGrid 
          fadeDistance={30} 
          fadeStrength={5} 
          cellSize={1} 
          sectionSize={5} 
          sectionThickness={1.5} 
          sectionColor="#333" 
          cellColor="#222"
        />

        <Suspense fallback={null}>
          <mesh 
            rotation={[-Math.PI / 2, 0, 0]} 
            position={[0, -0.01, 0]} 
            receiveShadow 
            onClick={handlePlaneClick}
            onPointerDown={(e) => {
              setIsMouseDown(true);
              if (tool === 'brush') {
                recordHistory();
                const pos: [number, number, number] = [e.point.x, e.point.y, e.point.z];
                onAddElement(pos);
                lastBrushPos.current = new THREE.Vector3(...pos);
              }
            }}
            onPointerUp={() => {
              setIsMouseDown(false);
              lastBrushPos.current = null;
              extrudingInfo.current = null;
              if (controlsRef.current) controlsRef.current.enabled = true;
            }}
            onPointerMove={(e) => {
              setHoveredPos([e.point.x, e.point.y, e.point.z]);
              if (tool === 'brush' && isMouseDown) {
                const spacing = brushSize * 0.4;
                if (!lastBrushPos.current || e.point.distanceTo(lastBrushPos.current) > spacing) {
                  onAddElement([e.point.x, e.point.y, e.point.z]);
                  lastBrushPos.current = e.point.clone();
                }
                
                // Sculpting effect on existing elements
                const radius = brushSize * 2.5;
                elements.forEach(el => {
                  const elPos = new THREE.Vector3(...el.position);
                  const dist = e.point.distanceTo(elPos);
                  if (dist < radius) {
                    const intensity = (1 - dist / radius) * brushFalloff * 0.03;
                    const newScale = el.scale.map(s => s + intensity) as [number, number, number];
                    onUpdateElement(el.id, { scale: newScale });
                  }
                });
              } else if (extrudingInfo.current) {
                const info = extrudingInfo.current;
                const element = elements.find(el => el.id === info.id);
                if (element) {
                  // Calculate distance from start point along the normal
                  const currentPoint = e.point.clone();
                  const dragVec = currentPoint.sub(info.startPoint);
                  const dist = dragVec.dot(info.normal);
                  
                  if (dist > 0) {
                    const newScale = info.initialScale.clone().add(info.normal.clone().multiplyScalar(dist));
                    const newPos = info.initialPos.clone().add(info.normal.clone().multiplyScalar(dist * 0.5));
                    
                    onUpdateElement(info.id, {
                      scale: [newScale.x, newScale.y, newScale.z],
                      position: [newPos.x, newPos.y, newPos.z]
                    });
                  }
                }
              }
            }}
            onPointerOut={() => {
              setHoveredPos(null);
              setIsMouseDown(false);
              lastBrushPos.current = null;
            }}
          >
            <planeGeometry args={[100, 100]} />
            <meshStandardMaterial transparent opacity={0} />
          </mesh>

          <group ref={elementsGroupRef}>
            {elements.map((el) => (
              <Element 
                key={el.id} 
                element={el} 
                isSelected={selectedId === el.id}
                wireframe={wireframe}
                onClick={(e) => handleElementClick(e, el.id)}
                onPointerDown={(e) => {
                  if (tool === 'brush') {
                    e.stopPropagation();
                    setIsMouseDown(true);
                    recordHistory();
                    onAddElement([e.point.x, e.point.y, e.point.z]);
                    lastBrushPos.current = e.point.clone();
                  } else if (tool === 'extrude' && e.face) {
                    e.stopPropagation();
                    recordHistory();
                    const normal = e.face.normal.clone();
                    const mesh = e.object as THREE.Mesh;
                    normal.applyQuaternion(mesh.quaternion);
                    
                    const absNormal = new THREE.Vector3(Math.abs(e.face.normal.x), Math.abs(e.face.normal.y), Math.abs(e.face.normal.z));
                    const scale = new THREE.Vector3(...el.scale);
                    const offsetDist = absNormal.x * scale.x + absNormal.y * scale.y + absNormal.z * scale.z;
                    
                    const newPos: [number, number, number] = [
                      el.position[0] + normal.x * offsetDist,
                      el.position[1] + normal.y * offsetDist,
                      el.position[2] + normal.z * offsetDist
                    ];
                    
                    // Add the new element
                    onAddElement(newPos);
                    
                    // We need to wait for the next render to get the new element's ID if we want to pull it
                    // But we just updated App.tsx to set selectedId to the new element.
                    // So we can use that in the next frame or just store the info.
                    // For now, let's just use a small delay or assume the next element in the list is the one.
                    // Actually, we can just store the normal and start point and wait for the element to appear.
                    
                    extrudingInfo.current = {
                      id: '', // Will be filled in onPointerMove if empty
                      normal: normal,
                      initialPos: new THREE.Vector3(...newPos),
                      initialScale: new THREE.Vector3(1, 1, 1),
                      startPoint: e.point.clone()
                    };
                    if (controlsRef.current) controlsRef.current.enabled = false;
                  }
                }}
                onPointerUp={() => {
                  setIsMouseDown(false);
                  lastBrushPos.current = null;
                  extrudingInfo.current = null;
                  if (controlsRef.current) controlsRef.current.enabled = true;
                }}
                onPointerMove={(e) => {
                  if (tool === 'add' || tool === 'brush' || tool === 'extrude') {
                    e.stopPropagation();
                  }

                  if (snappingEnabled && (tool === 'add' || tool === 'brush')) {
                    setHoveredPos(getSnappedPoint(e));
                  }

                  if (tool === 'brush' && isMouseDown) {
                    const spacing = brushSize * 0.4;
                    if (!lastBrushPos.current || e.point.distanceTo(lastBrushPos.current) > spacing) {
                      const pos: [number, number, number] = snappingEnabled ? getSnappedPoint(e) : [e.point.x, e.point.y, e.point.z];
                      onAddElement(pos);
                      lastBrushPos.current = new THREE.Vector3(...pos);
                    }

                    // Sculpting effect on existing elements
                    const radius = brushSize * 2.5;
                    const brushPos = new THREE.Vector3(e.point.x, e.point.y, e.point.z);
                    elements.forEach(el => {
                      const elPos = new THREE.Vector3(...el.position);
                      const dist = brushPos.distanceTo(elPos);
                      if (dist < radius) {
                        const intensity = (1 - dist / radius) * brushFalloff * 0.03;
                        const newScale = el.scale.map(s => s + intensity) as [number, number, number];
                        onUpdateElement(el.id, { scale: newScale });
                      }
                    });
                  } else if (extrudingInfo.current) {
                    const info = extrudingInfo.current;
                    
                    // If we don't have the ID yet, try to find the newly selected element
                    if (!info.id && selectedId) {
                      info.id = selectedId;
                    }
                    
                    if (info.id) {
                      const currentPoint = e.point.clone();
                      const dragVec = currentPoint.sub(info.startPoint);
                      const dist = dragVec.dot(info.normal);
                      
                      if (dist > 0) {
                        const newScale = info.initialScale.clone().add(info.normal.clone().multiplyScalar(dist));
                        const newPos = info.initialPos.clone().add(info.normal.clone().multiplyScalar(dist * 0.5));
                        
                        onUpdateElement(info.id, {
                          scale: [newScale.x, newScale.y, newScale.z],
                          position: [newPos.x, newPos.y, newPos.z]
                        });
                      }
                    }
                  }
                }}
              />
            ))}
          </group>
        </Suspense>

        {selectedId && (tool === 'move' || tool === 'rotate' || tool === 'stretch') && (
          <TransformControls
            object={elementsGroupRef.current?.children.find(
              (child: any) => child.userData?.id === selectedId
            )}
            mode={tool === 'move' ? 'translate' : tool === 'rotate' ? 'rotate' : 'scale'}
            translationSnap={snappingEnabled ? 0.5 : null}
            rotationSnap={snappingEnabled ? Math.PI / 12 : null}
            onMouseDown={() => {
              recordHistory();
              setIsDraggingGizmo(true);
            }}
            onMouseUp={(e: any) => {
              setIsDraggingGizmo(false);
              const object = e.target.object;
              if (object) {
                onUpdateElement(selectedId, {
                  position: [object.position.x, object.position.y, object.position.z],
                  rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
                  scale: [object.scale.x, object.scale.y, object.scale.z]
                });
              }
            }}
          />
        )}

        {(tool === 'add' || tool === 'brush') && hoveredPos && (
          <>
            <mesh position={hoveredPos} scale={0.5}>
              <sphereGeometry args={[1, 16, 16]} />
              <meshStandardMaterial 
                color={activeColor} 
                roughness={activeRoughness}
                metalness={activeMetalness}
                transparent 
                opacity={0.3} 
              />
            </mesh>
            {symmetryEnabled && (
              <mesh 
                position={[
                  symmetryAxis === 'x' ? -hoveredPos[0] : hoveredPos[0],
                  symmetryAxis === 'y' ? -hoveredPos[1] : hoveredPos[1],
                  symmetryAxis === 'z' ? -hoveredPos[2] : hoveredPos[2]
                ]} 
                scale={0.5}
              >
                <sphereGeometry args={[1, 16, 16]} />
                <meshStandardMaterial 
                  color={activeColor} 
                  roughness={activeRoughness}
                  metalness={activeMetalness}
                  transparent 
                  opacity={0.2} 
                />
              </mesh>
            )}
          </>
        )}

        <ContactShadows position={[0, 0, 0]} opacity={0.4} scale={20} blur={2} far={4.5} />
        <CaptureHelper ref={captureRef} />
      </Canvas>

      {/* Light Controls Panel */}
      <div className="absolute top-6 left-6 flex flex-col gap-2 pointer-events-none">
        <button
          onClick={() => setIsLightPanelOpen(!isLightPanelOpen)}
          className="pointer-events-auto p-3 bg-zinc-900/80 backdrop-blur-md border border-white/10 rounded-2xl hover:bg-zinc-800 transition-all shadow-xl flex items-center gap-2 text-zinc-400 hover:text-white"
        >
          <Sun size={20} />
          <span className="text-[10px] font-bold uppercase tracking-widest">Lighting</span>
        </button>

        <button
          onClick={() => setWireframe(!wireframe)}
          className={cn(
            "pointer-events-auto p-3 backdrop-blur-md border border-white/10 rounded-2xl transition-all shadow-xl flex items-center gap-2",
            wireframe ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          )}
        >
          <Layers size={20} />
          <span className="text-[10px] font-bold uppercase tracking-widest">Wireframe</span>
        </button>

        {isLightPanelOpen && (
          <div className="pointer-events-auto w-64 bg-zinc-900/90 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-2xl flex flex-col gap-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
            <div className="flex justify-between items-center">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-white">Light Settings</h3>
              <div className="flex gap-2">
                <button 
                  onClick={() => setLightSettings({
                    ambientIntensity: 0.5,
                    ambientColor: '#ffffff',
                    spotIntensity: 1,
                    spotColor: '#ffffff',
                    spotPosition: [10, 10, 10],
                    spotCastShadow: true,
                    pointIntensity: 0.5,
                    pointColor: '#ffffff',
                    pointPosition: [-10, -10, -10],
                    envIntensity: 1,
                    envPreset: 'city',
                  })}
                  className="text-[8px] font-bold uppercase tracking-widest text-zinc-500 hover:text-white transition-colors"
                >
                  Reset
                </button>
                <button onClick={() => setIsLightPanelOpen(false)} className="text-zinc-500 hover:text-white">
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Ambient Light */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-zinc-400">
                <Sun size={14} />
                <span className="text-[9px] font-bold uppercase tracking-wider">Ambient Light</span>
              </div>
              
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[8px] text-zinc-500 uppercase font-bold">
                  <span>Intensity</span>
                  <span>{lightSettings.ambientIntensity.toFixed(1)}</span>
                </div>
                <input 
                  type="range" min="0" max="2" step="0.1" 
                  value={lightSettings.ambientIntensity} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, ambientIntensity: parseFloat(e.target.value) }))}
                  className="w-full accent-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Color</span>
                <input 
                  type="color" 
                  value={lightSettings.ambientColor} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, ambientColor: e.target.value }))}
                  className="w-full h-6 bg-transparent border-none cursor-pointer"
                />
              </div>
            </div>

            <div className="h-px bg-white/5" />

            {/* Spot Light */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-zinc-400">
                <Zap size={14} />
                <span className="text-[9px] font-bold uppercase tracking-wider">Spot Light</span>
              </div>
              
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[8px] text-zinc-500 uppercase font-bold">
                  <span>Intensity</span>
                  <span>{lightSettings.spotIntensity.toFixed(1)}</span>
                </div>
                <input 
                  type="range" min="0" max="20" step="0.5" 
                  value={lightSettings.spotIntensity} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, spotIntensity: parseFloat(e.target.value) }))}
                  className="w-full accent-white"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Cast Shadow</span>
                <input 
                  type="checkbox" 
                  checked={lightSettings.spotCastShadow} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, spotCastShadow: e.target.checked }))}
                  className="accent-emerald-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Color</span>
                <input 
                  type="color" 
                  value={lightSettings.spotColor} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, spotColor: e.target.value }))}
                  className="w-full h-6 bg-transparent border-none cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Position (X, Y, Z)</span>
                <div className="flex gap-2">
                  {lightSettings.spotPosition.map((val, i) => (
                    <input 
                      key={i}
                      type="number" 
                      value={val} 
                      onChange={(e) => {
                        const newPos = [...lightSettings.spotPosition] as [number, number, number];
                        newPos[i] = parseFloat(e.target.value);
                        setLightSettings(prev => ({ ...prev, spotPosition: newPos }));
                      }}
                      className="w-full bg-zinc-950 border border-white/10 rounded px-1 py-0.5 text-[10px] text-white"
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-white/5" />

            {/* Point Light */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-zinc-400">
                <Lightbulb size={14} />
                <span className="text-[9px] font-bold uppercase tracking-wider">Point Light</span>
              </div>
              
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[8px] text-zinc-500 uppercase font-bold">
                  <span>Intensity</span>
                  <span>{lightSettings.pointIntensity.toFixed(1)}</span>
                </div>
                <input 
                  type="range" min="0" max="10" step="0.1" 
                  value={lightSettings.pointIntensity} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, pointIntensity: parseFloat(e.target.value) }))}
                  className="w-full accent-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Color</span>
                <input 
                  type="color" 
                  value={lightSettings.pointColor} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, pointColor: e.target.value }))}
                  className="w-full h-6 bg-transparent border-none cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Position (X, Y, Z)</span>
                <div className="flex gap-2">
                  {lightSettings.pointPosition.map((val, i) => (
                    <input 
                      key={i}
                      type="number" 
                      value={val} 
                      onChange={(e) => {
                        const newPos = [...lightSettings.pointPosition] as [number, number, number];
                        newPos[i] = parseFloat(e.target.value);
                        setLightSettings(prev => ({ ...prev, pointPosition: newPos }));
                      }}
                      className="w-full bg-zinc-950 border border-white/10 rounded px-1 py-0.5 text-[10px] text-white"
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-white/5" />

            {/* Environment */}
            <div className="flex flex-col gap-3 pb-2">
              <div className="flex items-center gap-2 text-zinc-400">
                <Settings2 size={14} />
                <span className="text-[9px] font-bold uppercase tracking-wider">Environment</span>
              </div>
              
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[8px] text-zinc-500 uppercase font-bold">
                  <span>Intensity</span>
                  <span>{lightSettings.envIntensity.toFixed(1)}</span>
                </div>
                <input 
                  type="range" min="0" max="2" step="0.1" 
                  value={lightSettings.envIntensity} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, envIntensity: parseFloat(e.target.value) }))}
                  className="w-full accent-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[8px] text-zinc-500 uppercase font-bold">Preset</span>
                <select 
                  value={lightSettings.envPreset} 
                  onChange={(e) => setLightSettings(prev => ({ ...prev, envPreset: e.target.value as any }))}
                  className="w-full bg-zinc-950 border border-white/10 rounded px-1 py-1 text-[10px] text-white"
                >
                  {['city', 'apartment', 'lobby', 'night', 'park', 'studio', 'sunset', 'warehouse'].map(p => (
                    <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Camera Controls UI */}
      <div className="absolute top-6 right-6 flex flex-col gap-4 pointer-events-none">
        {/* View Presets */}
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-zinc-900/80 backdrop-blur-md border border-white/10 p-1 rounded-xl flex flex-col shadow-xl">
            <CameraButton onClick={() => setCameraView('top')} label="Top" />
            <CameraButton onClick={() => setCameraView('front')} label="Front" />
            <CameraButton onClick={() => setCameraView('side')} label="Side" />
            <CameraButton onClick={() => setCameraView('iso')} label="Iso" />
          </div>
        </div>

        {/* Navigation Controls */}
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-zinc-900/80 backdrop-blur-md border border-white/10 p-2 rounded-xl grid grid-cols-3 gap-1 shadow-xl">
            <div />
            <NavButton onClick={() => handlePan(0, 0.5)} icon={<ChevronUp size={14} />} />
            <div />
            <NavButton onClick={() => handlePan(-0.5, 0)} icon={<ChevronLeft size={14} />} />
            <NavButton onClick={() => handleRotate(Math.PI / 8)} icon={<RotateCw size={14} />} />
            <NavButton onClick={() => handlePan(0.5, 0)} icon={<ChevronRight size={14} />} />
            <div />
            <NavButton onClick={() => handlePan(0, -0.5)} icon={<ChevronDown size={14} />} />
            <div />
          </div>
          
          <div className="bg-zinc-900/80 backdrop-blur-md border border-white/10 p-1 rounded-xl flex shadow-xl">
            <NavButton onClick={() => handleZoom(1)} icon={<ZoomIn size={14} />} />
            <NavButton onClick={() => handleZoom(-1)} icon={<ZoomOut size={14} />} />
          </div>
        </div>
      </div>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-zinc-900/80 backdrop-blur-xl border border-white/10 p-2 rounded-2xl shadow-2xl">
        <div className="px-3 py-1 text-[10px] uppercase tracking-widest text-zinc-500 font-bold border-r border-white/10 mr-1">
          Stats
        </div>
        <div className="flex flex-col items-center px-4">
          <span className="text-white font-mono text-lg leading-none">{elements.length}</span>
          <span className="text-[8px] text-zinc-500 uppercase font-bold">Elements</span>
        </div>
      </div>
    </div>
  );
});



const CameraButton: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    onClick={onClick}
    className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-all"
  >
    {label}
  </button>
);

const NavButton: React.FC<{ onClick: () => void; icon: React.ReactNode }> = ({ onClick, icon }) => (
  <button
    onClick={onClick}
    className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-all flex items-center justify-center"
  >
    {icon}
  </button>
);

