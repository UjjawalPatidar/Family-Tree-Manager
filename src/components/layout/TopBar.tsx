import { LogOut, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export default function TopBar() {
  const { session, signOut } = useAuth();
  const email = session?.user?.email ?? 'Admin';

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 lg:px-8">
      <div className="lg:hidden w-10" />
      <div className="flex items-center gap-4 ml-auto">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <User className="w-4 h-4" />
          <span className="hidden sm:inline">{email}</span>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}
