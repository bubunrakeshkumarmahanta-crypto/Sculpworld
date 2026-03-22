import React from 'react';
import { Plus, Trash2, Move, Palette, Save, FolderOpen, Box, Circle, Undo2, Maximize, Minimize, Layers, StretchVertical, MousePointer2, Brush, Magnet, RotateCw, ArrowUpFromLine, Mail, Globe, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type ToolType = 'add' | 'move' | 'delete' | 'color' | 'inflate' | 'deflate' | 'flatten' | 'stretch' | 'brush' | 'rotate' | 'extrude' | 'texture';
export type SymmetryAxis = 'x' | 'y' | 'z';

interface SculptingToolsProps {
  tool: ToolType;
  setTool: (tool: ToolType) => void;
  shape: 'sphere' | 'box';
  setShape: (shape: 'sphere' | 'box') => void;
  activeColor: string;
  setActiveColor: (color: string) => void;
  activeRoughness: number;
  setActiveRoughness: (roughness: number) => void;
  activeMetalness: number;
  setActiveMetalness: (metalness: number) => void;
  activeTexture: string | null;
  setActiveTexture: (texture: string | null) => void;
  activeTextureTiling: number;
  setActiveTextureTiling: (tiling: number) => void;
  brushSize: number;
  setBrushSize: (size: number) => void;
  brushFalloff: number;
  setBrushFalloff: (falloff: number) => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpenGallery: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onRedo: () => void;
  canRedo: boolean;
  symmetryEnabled: boolean;
  setSymmetryEnabled: (enabled: boolean) => void;
  symmetryAxis: SymmetryAxis;
  setSymmetryAxis: (axis: SymmetryAxis) => void;
  snappingEnabled: boolean;
  setSnappingEnabled: (enabled: boolean) => void;
  onUpgrade: () => void;
  isPro: boolean;
  recordHistory: () => void;
  onOpenLibrary: () => void;
}

const COLORS = [
  '#ffffff', '#ff0000', '#00ff00', '#0000ff', 
  '#ffff00', '#ff00ff', '#00ffff', '#ffa500',
  '#8b4513', '#2f4f4f', '#ffd700', '#ff69b4'
];

const TEXTURES = [
  { name: 'None', url: null },
  { name: 'Wood', url: 'https://picsum.photos/seed/wood/512/512' },
  { name: 'Stone', url: 'https://picsum.photos/seed/stone/512/512' },
  { name: 'Metal', url: 'https://picsum.photos/seed/metal/512/512' },
  { name: 'Fabric', url: 'https://picsum.photos/seed/fabric/512/512' },
  { name: 'Grid', url: 'https://picsum.photos/seed/grid/512/512' },
];

export const SculptingTools: React.FC<SculptingToolsProps> = ({
  tool, setTool,
  shape, setShape,
  activeColor, setActiveColor,
  activeRoughness, setActiveRoughness,
  activeMetalness, setActiveMetalness,
  activeTexture, setActiveTexture,
  activeTextureTiling, setActiveTextureTiling,
  brushSize, setBrushSize,
  brushFalloff, setBrushFalloff,
  onSave, onSaveAs, onOpenGallery,
  onUndo, canUndo,
  onRedo, canRedo,
  symmetryEnabled, setSymmetryEnabled,
  symmetryAxis, setSymmetryAxis,
  snappingEnabled, setSnappingEnabled,
  onUpgrade, isPro,
  recordHistory,
  onOpenLibrary
}) => {
  return (
    <div className="flex flex-col gap-4 w-64 p-4 bg-zinc-950 border-r border-white/5 h-full overflow-y-auto custom-scrollbar">
      <div className="flex flex-col gap-1 mb-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tighter italic">SCULPTWORLD</h1>
            <p className="text-[10px] text-zinc-500 uppercase tracking-[0.2em] font-bold">3D Design Studio</p>
          </div>
          {!isPro && (
            <button 
              onClick={onUpgrade}
              className="px-2 py-1 bg-amber-500 text-black text-[10px] font-bold rounded uppercase tracking-wider hover:bg-amber-400 transition-colors"
            >
              Go Pro
            </button>
          )}
          {isPro && (
            <span className="px-2 py-1 bg-zinc-800 text-zinc-400 text-[10px] font-bold rounded uppercase tracking-wider">
              Pro
            </span>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Main Actions</label>
        <div className="grid grid-cols-2 gap-2">
          <ActionButton 
            active={false} 
            onClick={onSave}
            icon={<Save size={18} />}
            label="Save"
            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500 hover:text-white"
          />
          <ActionButton 
            active={false} 
            onClick={onSaveAs}
            icon={<Copy size={18} />}
            label="Save As"
            className="bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500 hover:text-white"
          />
        </div>
        <ActionButton 
          active={false} 
          onClick={onOpenGallery}
          icon={<FolderOpen size={18} />}
          label="Open Gallery"
          className="w-full bg-blue-500/10 text-blue-500 border-blue-500/20 hover:bg-blue-500 hover:text-white"
        />
        <div className="grid grid-cols-2 gap-2">
          <ActionButton 
            active={false} 
            onClick={onUndo}
            disabled={!canUndo}
            icon={<Undo2 size={18} />}
            label="Undo"
            className="w-full"
          />
          <ActionButton 
            active={false} 
            onClick={onRedo}
            disabled={!canRedo}
            icon={<Undo2 size={18} className="rotate-180 scale-y-[-1]" />}
            label="Redo"
            className="w-full"
          />
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Symmetry</label>
        <div className="flex flex-col gap-2">
          <ActionButton 
            active={symmetryEnabled} 
            onClick={() => setSymmetryEnabled(!symmetryEnabled)}
            icon={<div className={cn("w-3 h-3 rounded-full border-2", symmetryEnabled ? "bg-white border-white" : "border-zinc-700")} />}
            label={symmetryEnabled ? "Symmetry On" : "Symmetry Off"}
            className={cn(
              "w-full justify-start px-4",
              symmetryEnabled ? "bg-white/10 text-white border-white/20" : "bg-zinc-900 text-zinc-500 border-white/5"
            )}
          />
          {symmetryEnabled && (
            <div className="grid grid-cols-3 gap-1">
              {(['x', 'y', 'z'] as SymmetryAxis[]).map(axis => (
                <button
                  key={axis}
                  onClick={() => setSymmetryAxis(axis)}
                  className={cn(
                    "py-1 text-[10px] font-bold uppercase rounded-md border transition-all",
                    symmetryAxis === axis 
                      ? "bg-white text-black border-white" 
                      : "bg-zinc-900 text-zinc-500 border-white/5 hover:border-white/10"
                  )}
                >
                  {axis}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Precision</label>
        <ActionButton 
          active={snappingEnabled} 
          onClick={() => setSnappingEnabled(!snappingEnabled)}
          icon={<Magnet size={18} className={cn(snappingEnabled ? "text-white" : "text-zinc-500")} />}
          label={snappingEnabled ? "Snapping On" : "Snapping Off"}
          className={cn(
            "w-full justify-start px-4",
            snappingEnabled ? "bg-white/10 text-white border-white/20" : "bg-zinc-900 text-zinc-500 border-white/5"
          )}
        />
      </section>

      <div className="h-px bg-white/5 my-2" />

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Basic Tools</label>
        <div className="grid grid-cols-2 gap-2">
          <ToolButton 
            active={tool === 'add'} 
            onClick={() => setTool('add')}
            icon={<Plus size={18} />}
            label="Add"
          />
          <ToolButton 
            active={tool === 'move'} 
            onClick={() => setTool('move')}
            icon={<MousePointer2 size={18} />}
            label="Select"
          />
          <ToolButton 
            active={tool === 'delete'} 
            onClick={() => setTool('delete')}
            icon={<Trash2 size={18} />}
            label="Erase"
          />
          <ToolButton 
            active={tool === 'color'} 
            onClick={() => setTool('color')}
            icon={<Palette size={18} />}
            label="Paint"
          />
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Sculpting Tools</label>
        <div className="grid grid-cols-2 gap-2">
          <ToolButton 
            active={tool === 'inflate'} 
            onClick={() => setTool('inflate')}
            icon={<Maximize size={18} />}
            label="Inflate"
          />
          <ToolButton 
            active={tool === 'deflate'} 
            onClick={() => setTool('deflate')}
            icon={<Minimize size={18} />}
            label="Deflate"
          />
          <ToolButton 
            active={tool === 'flatten'} 
            onClick={() => setTool('flatten')}
            icon={<Layers size={18} />}
            label="Flatten"
          />
          <ToolButton 
            active={tool === 'stretch'} 
            onClick={() => setTool('stretch')}
            icon={<StretchVertical size={18} />}
            label="Stretch"
          />
          <ToolButton 
            active={tool === 'brush'} 
            onClick={() => setTool('brush')}
            icon={<Brush size={18} />}
            label="Brush"
          />
          <ToolButton 
            active={tool === 'rotate'} 
            onClick={() => setTool('rotate')}
            icon={<RotateCw size={18} />}
            label="Rotate"
          />
          <ToolButton 
            active={tool === 'extrude'} 
            onClick={() => setTool('extrude')}
            icon={<ArrowUpFromLine size={18} />}
            label="Extrude"
          />
          <ToolButton 
            active={tool === 'texture'} 
            onClick={() => setTool('texture')}
            icon={<Layers size={18} className="rotate-90" />}
            label="Texture"
          />
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Shape</label>
        <div className="flex gap-2">
          <ToolButton 
            active={shape === 'sphere'} 
            onClick={() => setShape('sphere')}
            icon={<Circle size={18} />}
            label="Sphere"
            className="flex-1"
          />
          <ToolButton 
            active={shape === 'box'} 
            onClick={() => setShape('box')}
            icon={<Box size={18} />}
            label="Cube"
            className="flex-1"
          />
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Brush Settings</label>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Size</label>
              <span className="text-[10px] font-mono text-zinc-500">{brushSize.toFixed(1)}</span>
            </div>
            <input 
              type="range" min="0.1" max="5" step="0.1" 
              value={brushSize} 
              onPointerDown={recordHistory}
              onChange={(e) => setBrushSize(parseFloat(e.target.value))}
              className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-white"
            />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Falloff</label>
              <span className="text-[10px] font-mono text-zinc-500">{(brushFalloff * 100).toFixed(0)}%</span>
            </div>
            <input 
              type="range" min="0" max="1" step="0.01" 
              value={brushFalloff} 
              onPointerDown={recordHistory}
              onChange={(e) => setBrushFalloff(parseFloat(e.target.value))}
              className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-white"
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex justify-between items-center">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Textures</label>
          <button 
            onClick={onOpenLibrary}
            className="text-[8px] font-bold text-emerald-500 hover:text-emerald-400 uppercase tracking-widest flex items-center gap-1 transition-colors"
          >
            <FolderOpen size={10} />
            Library
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {TEXTURES.map(t => (
            <button
              key={t.name}
              onClick={() => {
                recordHistory();
                setActiveTexture(t.url);
                if (tool !== 'add' && tool !== 'texture') setTool('texture');
              }}
              className={cn(
                "flex flex-col items-center gap-1 p-1 rounded-lg border transition-all",
                activeTexture === t.url ? "bg-white/10 border-white" : "bg-zinc-900 border-white/5 hover:border-white/10"
              )}
            >
              {t.url ? (
                <img src={t.url} alt={t.name} className="w-full aspect-square rounded object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full aspect-square rounded bg-zinc-800 flex items-center justify-center text-[8px] font-bold">None</div>
              )}
              <span className="text-[8px] font-bold uppercase truncate w-full text-center">{t.name}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 pt-2">
          <div className="flex justify-between items-center">
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Tiling</label>
            <span className="text-[10px] font-mono text-zinc-400">{activeTextureTiling.toFixed(1)}x</span>
          </div>
          <input 
            type="range" min="0.1" max="10" step="0.1" 
            value={activeTextureTiling} 
            onPointerDown={recordHistory}
            onChange={(e) => setActiveTextureTiling(parseFloat(e.target.value))}
            className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-white"
          />
        </div>
      </section>

      <section className="space-y-3">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Palette</label>
        <div className="grid grid-cols-4 gap-2">
          {COLORS.map(c => (
            <button
              key={c}
              onClick={() => {
                recordHistory();
                setActiveColor(c);
                if (tool !== 'add' && tool !== 'color') setTool('color');
              }}
              className={cn(
                "w-full aspect-square rounded-lg border-2 transition-all scale-90 hover:scale-100",
                activeColor === c ? "border-white shadow-[0_0_10px_rgba(255,255,255,0.3)]" : "border-transparent"
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </section>

      <section className="space-y-4 pt-2">
        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-center">
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Roughness</label>
            <span className="text-[10px] font-mono text-zinc-400">{activeRoughness.toFixed(2)}</span>
          </div>
          <input 
            type="range" min="0" max="1" step="0.01" 
            value={activeRoughness} 
            onPointerDown={recordHistory}
            onChange={(e) => setActiveRoughness(parseFloat(e.target.value))}
            className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-white"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-center">
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Metalness</label>
            <span className="text-[10px] font-mono text-zinc-400">{activeMetalness.toFixed(2)}</span>
          </div>
          <input 
            type="range" min="0" max="1" step="0.01" 
            value={activeMetalness} 
            onPointerDown={recordHistory}
            onChange={(e) => setActiveMetalness(parseFloat(e.target.value))}
            className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-white"
          />
        </div>
      </section>

      <div className="h-px bg-white/5 my-2" />

      <section className="space-y-3 pb-6">
        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Support & Contact</label>
        <div className="flex flex-col gap-2">
          <a 
            href="https://sculptworld.app" 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900 text-zinc-400 border border-white/5 hover:border-white/20 hover:bg-zinc-800 transition-all group"
          >
            <Globe size={16} className="group-hover:text-white transition-colors" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-tighter text-zinc-500">Website</span>
              <span className="text-xs font-medium text-zinc-300">sculptworld.app</span>
            </div>
          </a>
          <a 
            href="mailto:support@sculptworld.app" 
            className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900 text-zinc-400 border border-white/5 hover:border-white/20 hover:bg-zinc-800 transition-all group"
          >
            <Mail size={16} className="group-hover:text-white transition-colors" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-tighter text-zinc-500">Email</span>
              <span className="text-xs font-medium text-zinc-300">support@sculptworld.app</span>
            </div>
          </a>
        </div>
      </section>
    </div>
  );
};

const ToolButton: React.FC<{ active: boolean; onClick: () => void; icon: React.ReactNode; label: string; className?: string }> = ({ active, onClick, icon, label, className }) => (
  <button
    onClick={onClick}
    className={cn(
      "flex flex-col items-center justify-center gap-1 p-3 rounded-xl border transition-all duration-200",
      active 
        ? "bg-white text-black border-white shadow-lg" 
        : "bg-zinc-900 text-zinc-400 border-white/5 hover:border-white/20 hover:bg-zinc-800",
      className
    )}
  >
    {icon}
    <span className="text-[9px] font-bold uppercase tracking-tighter">{label}</span>
  </button>
);

const ActionButton: React.FC<{ active: boolean; onClick: () => void; icon: React.ReactNode; label: string; className?: string; disabled?: boolean }> = ({ active, onClick, icon, label, className, disabled }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={cn(
      "flex items-center justify-center gap-2 p-3 rounded-xl border transition-all duration-200 font-bold text-xs disabled:opacity-30 disabled:cursor-not-allowed",
      className || "bg-zinc-900 text-zinc-400 border-white/5 hover:border-white/20 hover:bg-zinc-800"
    )}
  >
    {icon}
    <span>{label}</span>
  </button>
);
