import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ShopContextProvider } from './context/ShopContext';
import { CartProvider } from './context/CartContext';
import { ShopAccountProvider } from './context/ShopAccountContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import BecomeSeller from './pages/BecomeSeller';
import SellerDashboard from './pages/SellerDashboard';
import SellerAnalytics from './pages/SellerAnalytics';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import PaymentCallback from './pages/PaymentCallback';
import Orders from './pages/Orders';
import ShopLogin from './pages/ShopLogin';
import OrderDetail from './pages/OrderDetail';
import SellerOrders from './pages/SellerOrders';
import SellerOrderManagement from './pages/SellerOrderManagement';
import AdminDashboard from './pages/AdminDashboard';
import AdminSellers from './pages/AdminSellers';
import AdminOrders from './pages/AdminOrders';
import AdminAnalytics from './pages/AdminAnalytics';
import SellerProducts from './pages/SellerProducts';
import PureVisualsTemplate from './pages/PureVisualsTemplate';
import { isDemoActive } from './demo/storage';
import ScrollToTop from './components/common/ScrollToTop';

// Demo and waitlist pages are loaded on demand to keep the main bundle small.
const DemoStart = lazy(() => import('./pages/DemoStart'));
const Waitlist = lazy(() => import('./pages/Waitlist'));
const DemoLayer = lazy(() => import('./demo/DemoLayer'));
const demoActive = isDemoActive();

// Smart fallback component that redirects based on auth status
function SmartFallback() {
  const { user } = useAuth();

  // If user is logged in, redirect based on role
  if (user) {
    if (user.role === 'admin') {
      return <Navigate to="/admin/dashboard" replace />;
    } else if (user.role === 'seller') {
      return <Navigate to="/seller/dashboard" replace />;
    } else {
      // An account made at a store, logged in here to open a store of their own
      return <Navigate to="/become-seller" replace />;
    }
  }

  // If not logged in, redirect to Coming Soon page
  return <Navigate to="/" replace />;
}

function App() {
  return (
    <Router>
      <ScrollToTop />
      <AuthProvider>
        <ShopContextProvider>
          <ShopAccountProvider>
          <CartProvider>
            <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/demo" element={<Suspense fallback={null}><DemoStart /></Suspense>} />
          <Route path="/waitlist" element={<Suspense fallback={null}><Waitlist /></Suspense>} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Shop pages - public */}
          <Route path="/shop/:shopSlug" element={<Shop />} />
          <Route path="/shop/:shopSlug/product/:productSlug" element={<ProductDetail />} />
          {/* Each shop has its own cart, checkout and orders. No account needed. */}
          <Route path="/shop/:shopSlug/cart" element={<Cart />} />
          <Route path="/shop/:shopSlug/checkout" element={<Checkout />} />
          <Route path="/shop/:shopSlug/orders" element={<Orders />} />
          <Route path="/shop/:shopSlug/orders/:trackingToken" element={<OrderDetail />} />
          <Route path="/shop/:shopSlug/login" element={<ShopLogin key="login" mode="login" />} />
          <Route path="/shop/:shopSlug/signup" element={<ShopLogin key="signup" mode="signup" />} />
          {/* Payment callback - public/guest access supported */}
          <Route path="/payment/callback" element={<PaymentCallback />} />
          {/* Tracking links in emails; opens the order inside its shop */}
          <Route path="/orders/track/:trackingToken" element={<OrderDetail />} />
          {/* Order lookup outside any shop */}
          <Route path="/orders" element={<Orders />} />

          {/* Home page */}
          <Route path="/" element={<PureVisualsTemplate />} />

          {/* New PureVisuals landing page (separate route while we iterate) */}
          <Route path="/purevisuals" element={<PureVisualsTemplate />} />

          {/* Seller landing page - hidden route */}
          <Route path="/buy-tree/become-a-seller" element={<Landing />} />

          <Route
            path="/become-seller"
            element={
              <ProtectedRoute>
                <BecomeSeller />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/dashboard"
            element={
              <ProtectedRoute>
                <SellerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/orders"
            element={
              <ProtectedRoute>
                <SellerOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/order-management"
            element={
              <ProtectedRoute>
                <SellerOrderManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/products"
            element={
              <ProtectedRoute>
                <SellerProducts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seller/analytics"
            element={
              <ProtectedRoute>
                <SellerAnalytics />
              </ProtectedRoute>
            }
          />
          {/* Admin Routes - requires admin role */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sellers"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminSellers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminAnalytics />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<SmartFallback />} />
            </Routes>
            {demoActive && (
              <Suspense fallback={null}>
                <DemoLayer />
              </Suspense>
            )}
          </CartProvider>
          </ShopAccountProvider>
        </ShopContextProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
