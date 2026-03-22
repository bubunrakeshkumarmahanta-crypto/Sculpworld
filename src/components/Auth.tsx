import React from 'react';
import { auth, signInWithGoogle, logout } from '../firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { LogIn, LogOut, User as UserIcon } from 'lucide-react';

export const Auth: React.FC = () => {
  const [user, loading] = useAuthState(auth);

  if (loading) return <div className="animate-pulse bg-zinc-800 h-10 w-32 rounded-full" />;

  if (user) {
    return (
      <div className="flex items-center gap-3 bg-zinc-900/50 backdrop-blur-md border border-white/10 p-1.5 pr-4 rounded-full shadow-lg">
        {user.photoURL ? (
          <img src={user.photoURL} alt={user.displayName || 'User'} className="w-8 h-8 rounded-full border border-white/20" referrerPolicy="no-referrer" />
        ) : (
          <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center">
            <UserIcon size={16} className="text-zinc-400" />
          </div>
        )}
        <div className="flex flex-col">
          <span className="text-xs font-medium text-white truncate max-w-[100px]">{user.displayName}</span>
          <button 
            onClick={logout}
            className="text-[10px] text-zinc-400 hover:text-white transition-colors flex items-center gap-1"
          >
            <LogOut size={10} /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={signInWithGoogle}
      className="flex items-center gap-2 bg-white text-black px-4 py-2 rounded-full font-medium hover:bg-zinc-200 transition-all shadow-lg active:scale-95"
    >
      <LogIn size={18} />
      <span>Sign in with Google</span>
    </button>
  );
};
