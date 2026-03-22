import React, { useEffect, useState } from 'react';
import { db, auth, OperationType, handleFirestoreError } from '../firebase';
import { collection, query, where, onSnapshot, deleteDoc, doc, addDoc, serverTimestamp } from 'firebase/firestore';
import { X, Trash2, Box, Copy } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface GalleryProps {
  isOpen: boolean;
  onClose: () => void;
  onLoad: (id: string, name: string, data: string) => void;
}

interface SculptureDoc {
  id: string;
  name: string;
  data: string;
  thumbnail?: string;
  userId: string;
  createdAt: any;
}

export const Gallery: React.FC<GalleryProps> = ({ isOpen, onClose, onLoad }) => {
  const [sculptures, setSculptures] = useState<SculptureDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser || !isOpen) return;

    const q = query(
      collection(db, 'sculptures'),
      where('userId', '==', auth.currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as SculptureDoc));
      setSculptures(docs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sculptures');
    });

    return () => unsubscribe();
  }, [isOpen]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Delete this sculpture?')) return;
    try {
      await deleteDoc(doc(db, 'sculptures', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sculptures/${id}`);
    }
  };

  const handleDuplicate = async (e: React.MouseEvent, sculpture: SculptureDoc) => {
    e.stopPropagation();
    if (!auth.currentUser) return;

    const newName = prompt('Enter a name for the duplicate:', `${sculpture.name} (Copy)`);
    if (!newName) return;

    try {
      await addDoc(collection(db, 'sculptures'), {
        userId: auth.currentUser.uid,
        name: newName,
        data: sculpture.data,
        thumbnail: sculpture.thumbnail || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'sculptures');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
      />
      
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="relative w-full max-w-4xl max-h-[80vh] bg-zinc-950 border border-white/10 rounded-3xl overflow-hidden flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between p-6 border-bottom border-white/5">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Your Gallery</h2>
            <p className="text-xs text-zinc-500 uppercase font-bold tracking-widest">Saved Designs</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
            <X size={24} className="text-zinc-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            </div>
          ) : sculptures.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-zinc-500 gap-4">
              <Box size={48} strokeWidth={1} />
              <p className="font-medium">No sculptures found. Start creating!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {sculptures.map((s) => (
                <div 
                  key={s.id}
                  onClick={() => {
                    onLoad(s.id, s.name, s.data);
                    onClose();
                  }}
                  className="group relative bg-zinc-900 border border-white/5 rounded-2xl p-4 cursor-pointer hover:border-white/20 hover:bg-zinc-800 transition-all"
                >
                  <div className="aspect-square bg-zinc-950 rounded-xl mb-3 flex items-center justify-center overflow-hidden relative">
                    {s.thumbnail ? (
                      <img src={s.thumbnail} alt={s.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <Box size={40} className="text-zinc-800 group-hover:text-zinc-700 transition-colors" />
                    )}
                  </div>
                  <h3 className="text-white font-bold truncate">{s.name}</h3>
                  <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-tighter">
                    {s.createdAt?.toDate().toLocaleDateString() || 'Recently'}
                  </p>
                  
                  <div className="absolute top-6 right-6 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={(e) => handleDuplicate(e, s)}
                      title="Duplicate"
                      className="p-2 bg-blue-500/10 text-blue-500 rounded-lg hover:bg-blue-500 hover:text-white transition-all"
                    >
                      <Copy size={14} />
                    </button>
                    <button 
                      onClick={(e) => handleDelete(e, s.id)}
                      title="Delete"
                      className="p-2 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
