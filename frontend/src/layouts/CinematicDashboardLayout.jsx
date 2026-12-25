import { useState, useEffect } from 'react';
import useEscapeKey from '../hooks/useEscapeKey';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import useSmoothScroll from '../hooks/useSmoothScroll';
import { useAuth } from '../context/AuthContext';

const DESKTOP_QUERY = '(min-width: 1024px)';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e) => setIsDesktop(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

const NAV = {
  seller: [
    { id: 'dashboard', label: 'Overview', path: '/seller/dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'products', label: 'Products', path: '/seller/products', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
    { id: 'orders', label: 'Orders', path: '/seller/orders', icon: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z' },
    { id: 'analytics', label: 'Analytics', path: '/seller/analytics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  ],
  admin: [
    { id: 'dashboard', label: 'Overview', path: '/admin/dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'sellers', label: 'Sellers', path: '/admin/sellers', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'orders', label: 'Orders', path: '/admin/orders', icon: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z' },
    { id: 'analytics', label: 'Analytics', path: '/admin/analytics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  ],
};

/** The frame around every signed-in page. area: 'seller' or 'admin'. */
export default function CinematicDashboardLayout({ children, area = 'seller' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, refreshUser } = useAuth();
  
  // Default to open based on user preference
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Below laptop width the sidebar becomes a slide-out menu behind a top bar.
  const isDesktop = useIsDesktop();
  const [menuOpen, setMenuOpen] = useState(false);
  useEscapeKey(menuOpen, () => setMenuOpen(false));
  const collapsed = isDesktop && sidebarCollapsed;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Automatically refresh user if logged in but seller details are missing
  useEffect(() => {
    if (area === 'seller' && user && !user?.seller?.shop_slug && refreshUser) {
      refreshUser();
    }
  }, [area, user, refreshUser]);

  // Lenis for buttery smooth scrolling across the dashboard
  useSmoothScroll(1.2);

  const navItems = NAV[area];
  const storefront = area === 'seller' && user?.seller?.shop_slug ? `/shop/${user.seller.shop_slug}` : null;

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-900 font-cinematic selection:bg-cinematic-dark/20">
      
      {/* SIDEBAR */}
      {/* MOBILE TOP BAR */}
      {!isDesktop && (
        <div className="fixed top-0 inset-x-0 h-16 z-40 bg-white/90 backdrop-blur-xl border-b border-zinc-200 flex items-center justify-between px-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className="w-10 h-10 -ml-1 flex items-center justify-center rounded-xl text-zinc-700 hover:bg-zinc-100"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-black text-lg tracking-tight text-cinematic-dark">
            {navItems.find((item) => location.pathname.includes(item.path))?.label || 'BuyTree'}
          </span>
          {storefront ? (
            <a
              href={storefront}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View storefront"
              className="w-10 h-10 -mr-1 flex items-center justify-center rounded-xl text-zinc-700 hover:bg-zinc-100"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          ) : (
            <span className="w-10" />
          )}
        </div>
      )}

      {/* Backdrop behind the mobile menu */}
      <AnimatePresence>
        {!isDesktop && menuOpen && (
          <Motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <Motion.aside 
        initial={false}
        animate={
          isDesktop
            ? { width: collapsed ? '80px' : '260px', x: 0 }
            : { width: '280px', x: menuOpen ? 0 : -300 }
        }
        transition={{ type: 'tween', duration: 0.25 }}
        className={`fixed top-0 left-0 h-[100dvh] border-r border-zinc-200 z-50 flex flex-col overflow-hidden shadow-sm ${
          isDesktop ? 'bg-white/80 backdrop-blur-xl' : 'bg-white shadow-2xl'
        }`}
        aria-hidden={!isDesktop && !menuOpen}
      >
        {/* Header / Logo */}
        <div className="h-20 flex items-center px-6 border-b border-zinc-100 shrink-0">
          <div className="w-8 h-8 rounded-full bg-cinematic-dark flex items-center justify-center shrink-0 shadow-md">
            <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.87-3.13-7-7-7z"/>
            </svg>
          </div>
          {!collapsed && (
            <Motion.span 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="ml-4 font-black text-xl tracking-tight text-cinematic-dark whitespace-nowrap"
            >
              {area === 'admin' ? 'BuyTree Admin' : 'BuyTree'}
            </Motion.span>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-8 flex flex-col gap-2 overflow-y-auto overflow-x-hidden">
          {navItems.map((item) => {
            const isActive = location.pathname.includes(item.path);
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                className={`relative flex items-center px-3 py-3 rounded-xl transition-all duration-300 group ${
                  isActive ? 'text-cinematic-dark bg-cinematic-dark/5' : 'text-zinc-500 hover:text-cinematic-dark hover:bg-zinc-50'
                }`}
              >
                {isActive && (
                  <Motion.div 
                    layoutId="activeNavTab"
                    className="absolute inset-0 bg-cinematic-dark/5 border border-cinematic-dark/10 rounded-xl"
                    initial={false}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
                <svg className="w-5 h-5 shrink-0 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                </svg>
                {!collapsed && (
                  <span className="ml-4 text-sm font-bold tracking-wide relative z-10 whitespace-nowrap">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* View Storefront */}
        {storefront && (
          <div className="px-4 py-4 border-t border-zinc-100">
            <a
              href={storefront}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-full flex items-center justify-center gap-3 p-3 rounded-xl bg-zinc-900 text-white hover:bg-cinematic-dark font-bold transition-colors shadow-sm group`}
              title="View Storefront"
            >
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              {!collapsed && <span className="text-[10px] uppercase tracking-widest whitespace-nowrap">View Storefront</span>}
            </a>
          </div>
        )}

        {/* Toggle Collapse (desktop only) */}
        <div className={`p-4 border-t border-zinc-100 ${isDesktop ? '' : 'hidden'}`}>
          <button 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="w-full flex items-center justify-center p-3 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-50 transition-all"
          >
            <svg className={`w-5 h-5 transition-transform duration-300 ${sidebarCollapsed ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        </div>

        {/* User Profile */}
        <div className="p-4 border-t border-zinc-100 bg-zinc-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-cinematic-light/20 border border-cinematic-dark/10 flex items-center justify-center shrink-0">
               <span className="text-cinematic-dark font-bold text-sm">
                 {user?.firstName?.charAt(0) || 'U'}
               </span>
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0 overflow-hidden">
                <p className="text-sm font-bold text-zinc-800 truncate">
                  {user?.firstName} {user?.lastName}
                </p>
                <button onClick={logout} className="text-xs font-bold text-zinc-400 hover:text-red-500 uppercase tracking-widest transition-colors mt-0.5 block">
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </Motion.aside>

      {/* MAIN CONTENT */}
      <Motion.main 
        initial={false}
        animate={{ marginLeft: isDesktop ? (collapsed ? '80px' : '260px') : '0px' }}
        className={`min-h-screen transition-all duration-300 relative z-10 ${isDesktop ? '' : 'pt-16'}`}
      >
        <div className="max-w-7xl mx-auto px-4 py-6 sm:p-6 lg:p-12">
          {/* Light subtle background blob */}
          <div className="fixed top-0 left-0 w-full h-[50vh] bg-gradient-to-br from-cinematic-light/10 to-transparent pointer-events-none -z-10" />
          
          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </Motion.div>
        </div>
      </Motion.main>

    </div>
  );
}
