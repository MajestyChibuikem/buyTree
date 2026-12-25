import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { portalHome } from '../../utils/portalHome';

export default function ProtectedRoute({ children, requiredRole, requiresStore = false }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa]" role="status" aria-label="Loading">
        <div className="w-10 h-10 border-4 border-cinematic-dark border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    // Save current location to redirect back after login
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  // Seller pages have nothing to show until the store exists
  if (requiresStore && !user?.seller) {
    return <Navigate to={portalHome(user)} replace />;
  }

  return children;
}
