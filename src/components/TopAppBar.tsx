import { ArrowLeft, LogIn, LogOut, Volume2, VolumeX } from 'lucide-react';
import type { User } from 'firebase/auth';

interface TopAppBarProps {
  title: string;
  showBack: boolean;
  onBack: () => void;
  activeScreen?: 'home' | 'host-setup' | 'join' | 'room';
  onNavigate?: (screen: 'home' | 'host-setup' | 'join') => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function TopAppBar({
  title,
  showBack,
  onBack,
  activeScreen,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  muted,
  onToggleMute,
}: TopAppBarProps) {
  return (
    <header className="sticky top-0 z-40 pt-safe bg-[#10131C]/90 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Back navigation button or brand wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          {showBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="material-ripple min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-white truncate whitespace-nowrap">
            {title}
          </span>
        </div>

        {/* Center: Clean single-line navigation links on desktop when outside active room */}
        {onNavigate && activeScreen !== 'room' && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeScreen === 'home' ? 'text-amber-400' : 'text-slate-300 hover:text-white'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeScreen === 'join' ? 'text-amber-400' : 'text-slate-300 hover:text-white'
              }`}
            >
              Join Game
            </button>
            <button
              type="button"
              onClick={() => onNavigate('host-setup')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeScreen === 'host-setup' ? 'text-amber-400' : 'text-slate-300 hover:text-white'
              }`}
            >
              Host Game
            </button>
          </nav>
        )}

        {/* Right: Sound toggle + Google Auth control */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="material-ripple min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          {authLoading ? (
            <span className="text-xs text-slate-400 px-2 whitespace-nowrap">Checking...</span>
          ) : user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.displayName || user.email}. Tap to sign out.`}
              className="material-ripple min-h-[40px] px-3 py-1.5 rounded-xl bg-[#181D2B] border border-white/10 text-xs font-medium text-slate-200 hover:bg-[#21283B] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <span className="max-w-[110px] truncate">{user.displayName?.split(' ')[0] || 'Player'}</span>
              <LogOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="material-ripple min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 text-[#10131C] text-xs font-semibold hover:bg-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
