import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db, OperationType, handleFirestoreError } from './firebase';
import { collection, addDoc, serverTimestamp, updateDoc, doc } from 'firebase/firestore';
import { ThreeCanvas, SculptureElement, ThreeCanvasRef } from './components/ThreeCanvas';
import { SculptingTools, ToolType, SymmetryAxis } from './components/SculptingTools';
import { Auth } from './components/Auth';
import { Gallery } from './components/Gallery';
import { AssetLibrary } from './components/AssetLibrary';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2, Github, Globe } from 'lucide-react';
import { loadStripe } from '@stripe/stripe-js';

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '');

export default function App() {
  const [user] = useAuthState(auth);
  const canvasRef = useRef<ThreeCanvasRef>(null);
  const [elements, setElements] = useState<SculptureElement[]>([]);
  const [undoStack, setUndoStack] = useState<SculptureElement[][]>([]);
  const [redoStack, setRedoStack] = useState<SculptureElement[][]>([]);
  const [tool, setTool] = useState<ToolType>('add');
  const [shape, setShape] = useState<'sphere' | 'box'>('sphere');
  const [activeColor, setActiveColor] = useState('#ffffff');
  const [activeRoughness, setActiveRoughness] = useState(0.5);
  const [activeMetalness, setActiveMetalness] = useState(0.5);
  const [activeTexture, setActiveTexture] = useState<string | null>(null);
  const [activeTextureTiling, setActiveTextureTiling] = useState(1);
  const [brushSize, setBrushSize] = useState(1.0);
  const [brushFalloff, setBrushFalloff] = useState(0.5);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isPro, setIsPro] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [symmetryEnabled, setSymmetryEnabled] = useState(false);
  const [symmetryAxis, setSymmetryAxis] = useState<SymmetryAxis>('x');
  const [snappingEnabled, setSnappingEnabled] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [currentSculptureId, setCurrentSculptureId] = useState<string | null>(null);
  const [currentSculptureName, setCurrentSculptureName] = useState<string>('My Sculpture');
  const elementsRef = useRef(elements);

  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);

  // Save state to history for undo
  const recordHistory = useCallback(() => {
    setUndoStack(prev => [...prev.slice(-19), elementsRef.current]);
    setRedoStack([]); // Clear redo stack on new action
  }, []);

  const handleAddElement = useCallback((position: [number, number, number]) => {
    const newId = Math.random().toString(36).substr(2, 9);
    const newElement: SculptureElement = {
      id: newId,
      position,
      scale: [brushSize, brushSize, brushSize],
      rotation: [0, 0, 0],
      color: activeColor,
      roughness: activeRoughness,
      metalness: activeMetalness,
      textureUrl: activeTexture || undefined,
      textureTiling: activeTextureTiling,
      type: shape
    };

    if (symmetryEnabled) {
      const mirroredPos: [number, number, number] = [...position];
      const axisIdx = symmetryAxis === 'x' ? 0 : symmetryAxis === 'y' ? 1 : 2;
      mirroredPos[axisIdx] = -position[axisIdx];

      const mirroredElement: SculptureElement = {
        ...newElement,
        id: Math.random().toString(36).substr(2, 9),
        position: mirroredPos,
        symmetryPairId: newElement.id
      };
      newElement.symmetryPairId = mirroredElement.id;
      setElements(prev => [...prev, newElement, mirroredElement]);
    } else {
      setElements(prev => [...prev, newElement]);
    }
    setSelectedId(newId);
  }, [activeColor, activeRoughness, activeMetalness, activeTexture, activeTextureTiling, shape, symmetryEnabled, symmetryAxis, brushSize]);

  const handleUpdateElement = useCallback((id: string, updates: Partial<SculptureElement>) => {
    setElements(prev => {
      const target = prev.find(el => el.id === id);
      if (!target) return prev;

      let newElements = prev.map(el => el.id === id ? { ...el, ...updates } : el);

      if (target.symmetryPairId) {
        const pairId = target.symmetryPairId;
        const mirroredUpdates = { ...updates };
        
        // If position or scale or rotation is updated, we might need to mirror it
        if (updates.position) {
          const axisIdx = symmetryAxis === 'x' ? 0 : symmetryAxis === 'y' ? 1 : 2;
          const pos = [...updates.position] as [number, number, number];
          pos[axisIdx] = -pos[axisIdx];
          mirroredUpdates.position = pos;
        }

        if (updates.rotation) {
          const axisIdx = symmetryAxis === 'x' ? 0 : symmetryAxis === 'y' ? 1 : 2;
          const rot = [...updates.rotation] as [number, number, number];
          if (axisIdx === 0 || axisIdx === 2) {
            rot[1] = -rot[1];
          }
          mirroredUpdates.rotation = rot;
        }

        newElements = newElements.map(el => el.id === pairId ? { ...el, ...mirroredUpdates } : el);
      }
      return newElements;
    });
  }, [symmetryAxis]);

  // Real-time updates for selected element
  useEffect(() => {
    if (selectedId) {
      handleUpdateElement(selectedId, {
        color: activeColor,
        roughness: activeRoughness,
        metalness: activeMetalness,
        textureUrl: activeTexture || undefined,
        textureTiling: activeTextureTiling
      });
    }
  }, [activeColor, activeRoughness, activeMetalness, activeTexture, activeTextureTiling, selectedId, handleUpdateElement]);

  const handleRemoveElement = useCallback((id: string) => {
    setElements(prev => {
      const target = prev.find(el => el.id === id);
      if (!target) return prev;
      
      let newElements = prev.filter(el => el.id !== id);
      if (target.symmetryPairId) {
        newElements = newElements.filter(el => el.id !== target.symmetryPairId);
      }
      return newElements;
    });
    if (selectedId === id) setSelectedId(null);
  }, [selectedId]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack(prev => [...prev, elements]);
    setElements(previous);
    setUndoStack(prev => prev.slice(0, -1));
  }, [undoStack, elements]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack(prev => [...prev, elements]);
    setElements(next);
    setRedoStack(prev => prev.slice(0, -1));
  }, [redoStack, elements]);

  const handleUpgrade = useCallback(async () => {
    if (isUpgrading) return;
    setIsUpgrading(true);
    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          priceId: import.meta.env.VITE_STRIPE_PRICE_ID || 'price_placeholder',
          successUrl: `${window.location.origin}?payment=success`,
          cancelUrl: `${window.location.origin}?payment=cancel`,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);
      
      const stripe = await stripePromise;
      if (stripe) {
        const { error } = await (stripe as any).redirectToCheckout({ sessionId: data.id });
        if (error) throw error;
      }
    } catch (error: any) {
      console.error('Upgrade error:', error);
      alert(`Failed to start checkout: ${error.message}`);
    } finally {
      setIsUpgrading(false);
    }
  }, [isUpgrading]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') {
      setIsPro(true);
      alert('Welcome to Pro! Your payment was successful.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleSave = async () => {
    if (!user) {
      alert('Please sign in to save your sculptures!');
      return;
    }
    if (elements.length === 0) {
      alert('Add some shapes to your sculpture first!');
      return;
    }

    // Capture thumbnail
    const thumbnail = canvasRef.current?.captureThumbnail() || '';

    if (currentSculptureId) {
      try {
        await updateDoc(doc(db, 'sculptures', currentSculptureId), {
          data: JSON.stringify(elements),
          thumbnail,
          updatedAt: serverTimestamp(),
        });
        alert('Sculpture updated!');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `sculptures/${currentSculptureId}`);
      }
    } else {
      const name = prompt('Name your sculpture:', currentSculptureName);
      if (!name) return;

      try {
        const docRef = await addDoc(collection(db, 'sculptures'), {
          userId: user.uid,
          name,
          data: JSON.stringify(elements),
          thumbnail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setCurrentSculptureId(docRef.id);
        setCurrentSculptureName(name);
        alert('Sculpture saved to your gallery!');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'sculptures');
      }
    }
  };

  const handleSaveAs = async () => {
    if (!user) {
      alert('Please sign in to save your sculptures!');
      return;
    }
    if (elements.length === 0) {
      alert('Add some shapes to your sculpture first!');
      return;
    }

    const name = prompt('Save as new sculpture:', `${currentSculptureName} (Copy)`);
    if (!name) return;

    // Capture thumbnail
    const thumbnail = canvasRef.current?.captureThumbnail() || '';

    try {
      const docRef = await addDoc(collection(db, 'sculptures'), {
        userId: user.uid,
        name,
        data: JSON.stringify(elements),
        thumbnail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCurrentSculptureId(docRef.id);
      setCurrentSculptureName(name);
      alert('Saved as new sculpture!');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'sculptures');
    }
  };

  const handleLoad = (id: string, name: string, data: string) => {
    try {
      const loadedElements = JSON.parse(data).map((el: any) => ({
        ...el,
        scale: Array.isArray(el.scale) ? el.scale : [el.scale, el.scale, el.scale],
        rotation: Array.isArray(el.rotation) ? el.rotation : [0, el.rotation || 0, 0],
        roughness: el.roughness ?? 0.5,
        metalness: el.metalness ?? 0.5
      }));
      recordHistory();
      setElements(loadedElements);
      setCurrentSculptureId(id);
      setCurrentSculptureName(name);
    } catch (e) {
      console.error('Failed to load sculpture data', e);
    }
  };

  return (
    <div className="flex h-screen w-screen bg-zinc-950 text-zinc-300 overflow-hidden font-sans selection:bg-white selection:text-black">
      {/* Sidebar */}
      <AnimatePresence mode="wait">
        {isSidebarOpen && (
          <motion.div
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="z-40"
          >
            <SculptingTools 
              tool={tool} setTool={setTool}
              shape={shape} setShape={setShape}
              activeColor={activeColor} setActiveColor={setActiveColor}
              activeRoughness={activeRoughness} setActiveRoughness={setActiveRoughness}
              activeMetalness={activeMetalness} setActiveMetalness={setActiveMetalness}
              activeTexture={activeTexture} setActiveTexture={setActiveTexture}
              activeTextureTiling={activeTextureTiling} setActiveTextureTiling={setActiveTextureTiling}
              brushSize={brushSize} setBrushSize={setBrushSize}
              brushFalloff={brushFalloff} setBrushFalloff={setBrushFalloff}
              onSave={handleSave}
              onSaveAs={handleSaveAs}
              onOpenGallery={() => setIsGalleryOpen(true)}
              onOpenLibrary={() => setIsLibraryOpen(true)}
              onUndo={handleUndo}
              canUndo={undoStack.length > 0}
              onRedo={handleRedo}
              canRedo={redoStack.length > 0}
              onUpgrade={handleUpgrade}
              isPro={isPro}
              symmetryEnabled={symmetryEnabled}
              setSymmetryEnabled={setSymmetryEnabled}
              symmetryAxis={symmetryAxis}
              setSymmetryAxis={setSymmetryAxis}
              snappingEnabled={snappingEnabled}
              setSnappingEnabled={setSnappingEnabled}
              recordHistory={recordHistory}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 relative flex flex-col">
        {/* Header */}
        <header className="absolute top-0 left-0 right-0 z-30 p-6 flex justify-between items-start pointer-events-none">
          <div className="flex items-center gap-4 pointer-events-auto">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-3 bg-zinc-900/50 backdrop-blur-md border border-white/10 rounded-2xl hover:bg-zinc-800 transition-all shadow-xl"
            >
              {isSidebarOpen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
            </button>
            <div className="hidden sm:flex items-center gap-2 bg-zinc-900/50 backdrop-blur-md border border-white/10 px-4 py-2 rounded-full shadow-xl">
              <Globe size={14} className="text-emerald-500 animate-pulse" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-white">Live Studio</span>
            </div>
          </div>

          <div className="pointer-events-auto">
            <Auth />
          </div>
        </header>

        {/* 3D Viewport */}
        <div className="flex-1">
          <ThreeCanvas 
            ref={canvasRef}
            elements={elements}
            onAddElement={handleAddElement}
            onUpdateElement={handleUpdateElement}
            onRemoveElement={handleRemoveElement}
            recordHistory={recordHistory}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
            tool={tool}
            activeColor={activeColor}
            activeRoughness={activeRoughness}
            activeMetalness={activeMetalness}
            activeTexture={activeTexture}
            activeTextureTiling={activeTextureTiling}
            brushSize={brushSize}
            brushFalloff={brushFalloff}
            symmetryEnabled={symmetryEnabled}
            symmetryAxis={symmetryAxis}
            snappingEnabled={snappingEnabled}
            wireframe={wireframe}
            setWireframe={setWireframe}
          />
        </div>

        {/* Footer Info */}
        <footer className="absolute bottom-6 right-6 z-30 pointer-events-auto">
          <div className="flex items-center gap-4 bg-zinc-900/50 backdrop-blur-md border border-white/10 px-4 py-2 rounded-full shadow-xl">
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">SculptWorld v1.0</span>
            <div className="w-1 h-1 rounded-full bg-zinc-700" />
            <a href="#" className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 hover:text-white transition-colors flex items-center gap-1">
              <Github size={12} /> Docs
            </a>
          </div>
        </footer>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {isGalleryOpen && (
          <Gallery 
            isOpen={isGalleryOpen} 
            onClose={() => setIsGalleryOpen(false)} 
            onLoad={handleLoad}
          />
        )}
        {isLibraryOpen && (
          <AssetLibrary 
            isOpen={isLibraryOpen} 
            onClose={() => setIsLibraryOpen(false)}
            onSelectTexture={setActiveTexture}
          />
        )}
      </AnimatePresence>

      {/* Global Styles for Custom Scrollbar */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </div>
  );
}

