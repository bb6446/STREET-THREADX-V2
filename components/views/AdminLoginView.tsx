
import React from 'react';

interface AdminLoginViewProps {
  adminUsername: string;
  setAdminUsername: (s: string) => void;
  adminPassword: string;
  setAdminPassword: (s: string) => void;
  handleAdminLogin: (e: React.FormEvent) => void;
  handleGoogleLogin: (e: React.FormEvent) => void;
  loginError: string;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  adminUsername,
  setAdminUsername,
  adminPassword,
  setAdminPassword,
  handleAdminLogin,
  handleGoogleLogin,
  loginError
}) => {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#020202] pt-20">
       <div className="w-full max-w-md space-y-12 text-center">
          <div className="space-y-4">
            <h2 className="text-5xl font-black heading-font italic uppercase tracking-tighter text-white">STREET<span className="text-[#0055ff]">THREADX</span></h2>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">Authorized Personnel Management</p>
          </div>
          
          <div className="space-y-10">
            {/* Google Auth for Super Admin */}
            <div className="space-y-4">
              <p className="text-[8px] font-black uppercase tracking-[0.2em] text-[#0055ff]">Super_Admin_Relay</p>
              <form onSubmit={handleGoogleLogin}>
                <button type="submit" className="w-full bg-white text-black py-5 font-black uppercase text-[10px] tracking-[0.3em] hover:bg-[#0055ff] hover:text-white transition-all flex items-center justify-center gap-3">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Authenticate via Google
                </button>
              </form>
            </div>

            {/* Standard Auth for Staff */}
            <div className="space-y-4 pt-6 border-t border-zinc-800">
              <p className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">Standard_Relay</p>
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <input 
                  type="text" 
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="USERNAME" 
                  className="w-full bg-black border border-zinc-800 p-4 text-[10px] font-black tracking-widest text-white placeholder-zinc-700 outline-none focus:border-zinc-500 transition-colors"
                />
                <input 
                  type="password" 
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="ACCESS_CODE" 
                  className="w-full bg-black border border-zinc-800 p-4 text-[10px] font-black tracking-widest text-white placeholder-zinc-700 outline-none focus:border-zinc-500 transition-colors"
                />
                <button type="submit" className="w-full bg-zinc-900 border border-zinc-800 text-white py-4 font-black uppercase text-[10px] tracking-[0.3em] hover:bg-white hover:text-black transition-all">
                  Initialize Uplink
                </button>
              </form>
            </div>

            {loginError && <p className="text-[#0055ff] font-bold text-[10px] uppercase tracking-widest animate-pulse">{loginError}</p>}
          </div>
       </div>
    </div>
  );
};
