import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { 
  X, 
  Upload, 
  Trash2, 
  Image as ImageIcon, 
  Box, 
  Plus, 
  Search,
  Loader2,
  FileUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Asset {
  id: string;
  userId: string;
  name: string;
  type: 'texture' | 'model';
  data: string;
  createdAt: any;
}

interface AssetLibraryProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTexture: (url: string) => void;
  onSelectModel?: (data: string) => void;
}

export const AssetLibrary: React.FC<AssetLibraryProps> = ({ 
  isOpen, 
  onClose, 
  onSelectTexture,
  onSelectModel 
}) => {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'texture' | 'model'>('all');
  const [search, setSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, 'assets'),
      where('userId', '==', auth.currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const assetList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Asset[];
      setAssets(assetList.sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
      }));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'assets');
    });

    return () => unsubscribe();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !auth.currentUser) return;

    // Check file size (1MB limit for Firestore strings)
    if (file.size > 1024 * 1024) {
      alert('File is too large. Maximum size is 1MB.');
      return;
    }

    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        const type = file.type.startsWith('image/') ? 'texture' : 'model';
        
        await addDoc(collection(db, 'assets'), {
          userId: auth.currentUser!.uid,
          name: file.name,
          type,
          data: base64,
          createdAt: serverTimestamp()
        });
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      };
      reader.onerror = () => {
        alert('Failed to read file.');
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Upload error:', error);
      setUploading(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this asset?')) return;
    
    try {
      await deleteDoc(doc(db, 'assets', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `assets/${id}`);
    }
  };

  const filteredAssets = assets.filter(a => {
    const matchesFilter = filter === 'all' || a.type === filter;
    const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div 
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 20 }}
          className="bg-zinc-900 border border-white/10 rounded-3xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-6 border-b border-white/5 flex justify-between items-center bg-zinc-900/50">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/10 rounded-xl">
                <FileUp className="text-emerald-400" size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Asset Library</h2>
                <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Manage your textures and models</p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-white/5 rounded-full transition-colors text-zinc-400 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {/* Toolbar */}
          <div className="px-6 py-4 border-b border-white/5 flex flex-wrap gap-4 items-center justify-between bg-zinc-900/30">
            <div className="flex gap-2 p-1 bg-zinc-950 rounded-xl border border-white/5">
              {(['all', 'texture', 'model'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                    filter === f ? "bg-white text-black shadow-lg" : "text-zinc-500 hover:text-white"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex-1 max-w-xs relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
              <input 
                type="text"
                placeholder="Search assets..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full bg-zinc-950 border border-white/5 rounded-xl py-2 pl-9 pr-4 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/20 transition-all"
              />
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:hover:bg-emerald-500 text-black rounded-xl text-xs font-bold uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20"
            >
              {uploading ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}
              {uploading ? 'Uploading...' : 'Upload Asset'}
            </button>
            <input 
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
              accept="image/*,.obj,.gltf,.glb"
            />
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
            {loading ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-500">
                <Loader2 className="animate-spin" size={32} />
                <p className="text-xs font-bold uppercase tracking-widest">Loading assets...</p>
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-4 text-zinc-600">
                <div className="p-6 bg-zinc-950 rounded-full border border-white/5">
                  <Upload size={40} strokeWidth={1} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-zinc-400">No assets found</p>
                  <p className="text-xs mt-1">Upload your first texture or model to get started</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredAssets.map(asset => (
                  <motion.div
                    layout
                    key={asset.id}
                    onClick={() => {
                      if (asset.type === 'texture') onSelectTexture(asset.data);
                      else if (asset.type === 'model' && onSelectModel) onSelectModel(asset.data);
                      onClose();
                    }}
                    className="group relative bg-zinc-950 border border-white/5 rounded-2xl overflow-hidden cursor-pointer hover:border-white/20 transition-all hover:shadow-xl"
                  >
                    <div className="aspect-square bg-zinc-900 flex items-center justify-center overflow-hidden">
                      {asset.type === 'texture' ? (
                        <img 
                          src={asset.data} 
                          alt={asset.name} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-zinc-500 group-hover:text-emerald-400 transition-colors">
                          <Box size={32} strokeWidth={1.5} />
                          <span className="text-[8px] font-bold uppercase tracking-widest">3D Model</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="p-3 bg-zinc-900/50 backdrop-blur-sm">
                      <p className="text-[10px] font-bold text-white truncate pr-6">{asset.name}</p>
                      <div className="flex items-center gap-1 mt-1">
                        {asset.type === 'texture' ? <ImageIcon size={8} className="text-zinc-500" /> : <Box size={8} className="text-zinc-500" />}
                        <span className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest">{asset.type}</span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => handleDelete(e, asset.id)}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-red-500/80 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-all backdrop-blur-md"
                    >
                      <Trash2 size={12} />
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-white/5 bg-zinc-950/50 text-center">
            <p className="text-[9px] font-bold text-zinc-600 uppercase tracking-[0.2em]">
              Supported formats: PNG, JPG, WEBP, OBJ, GLTF (Max 1MB)
            </p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
