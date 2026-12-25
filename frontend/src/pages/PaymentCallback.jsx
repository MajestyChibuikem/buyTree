import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { orderService } from '../services/api';
import { rememberOrder, shopPath, shopToken, writeShopData } from '../utils/shopScope';

const isProblem = (status) => status === 'failed' || status === 'refund';

export default function PaymentCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const verifiedReference = useRef(null);
  const [status, setStatus] = useState('verifying'); // verifying, success, failed, refund
  const [refundMessage, setRefundMessage] = useState('');
  const [orderData, setOrderData] = useState(null);
  const [trackingToken, setTrackingToken] = useState(null);
  const [shopSlug, setShopSlug] = useState(null); // the shop being paid

  useEffect(() => {
    const reference = searchParams.get('reference');
    // Verify each payment once, even if the effect runs again.
    if (reference && verifiedReference.current === reference) return;
    verifiedReference.current = reference;

    const verifyPayment = async () => {

      if (!reference) {
        setStatus('failed');
        return;
      }

      try {
        const response = await orderService.verifyPayment(reference);

        if (response.success) {
          setStatus('success');
          setOrderData(response.data);
          const slug = response.data?.shopSlug;
          setShopSlug(slug);

          const firstOrder = response.data?.orders?.[0];
          const token = firstOrder?.trackingToken;
          if (token) {
            setTrackingToken(token);
            // A signed-in buyer's order is in their account, on any device
            if (!shopToken(slug)) rememberOrder(slug, token);
          }

          // Empty the guest cart of this shop only. The server does it for signed-in buyers.
          writeShopData(slug, 'cart', []);

          // Redirect to orders or tracking page after 3 seconds
          setTimeout(() => {
            navigate(shopPath(slug, token ? `/orders/${token}` : '/orders'));
          }, 3000);
        } else {
          setStatus('failed');
        }
      } catch (error) {
        console.error('Payment verification error:', error);
        setShopSlug(error.response?.data?.data?.shopSlug || null);
        // Paid, but the order couldn't be fulfilled (e.g. sold out mid-payment).
        // The payment is recorded for a refund; tell the buyer that, not "failed".
        if (error.response?.data?.code === 'NEEDS_REFUND') {
          setRefundMessage(error.response.data.message);
          setStatus('refund');
          return;
        }
        setStatus('failed');
      }
    };

    verifyPayment();
  }, [searchParams, navigate]);

  const orderPath = shopSlug ? shopPath(shopSlug, trackingToken ? `/orders/${trackingToken}` : '/orders') : '/orders';
  const { eyebrow, title, message } = {
    verifying: {
      eyebrow: 'Payment',
      title: 'One moment.',
      message: "We're confirming your payment. Please keep this page open.",
    },
    success: {
      eyebrow: 'Payment received',
      title: 'Thank you.',
      message: 'Your order is placed and the shop has been told to start on it.',
    },
    refund: {
      eyebrow: 'Order not placed',
      title: "We couldn't finish your order.",
      message: refundMessage || 'Your payment will be refunded in full.',
    },
    failed: {
      eyebrow: 'Payment not confirmed',
      title: "We couldn't confirm your payment.",
      message: "If your bank shows you've been charged, please don't pay again. Check again in a minute, or look for your order confirmation email.",
    },
  }[status];

  const primary = 'w-full sm:w-auto px-10 py-5 bg-zinc-900 text-white font-black uppercase tracking-widest text-xs hover:bg-cinematic-dark transition-colors';
  const secondary = 'w-full sm:w-auto px-10 py-5 border-2 border-zinc-900 text-zinc-900 font-black uppercase tracking-widest text-xs hover:bg-zinc-900 hover:text-white transition-colors';

  return (
    <main className="min-h-screen bg-white font-cinematic text-zinc-900 flex items-center">
      <Motion.div
        key={status}
        // No fade: a buyer who has just paid should never see an empty page
        initial={{ y: 30 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-4xl mx-auto px-6 lg:px-12 py-16"
        role="status"
      >
        <p className={`font-bold tracking-[0.2em] uppercase text-xs mb-6 ${isProblem(status) ? 'text-red-600' : 'text-cinematic-dark'}`}>
          {eyebrow}
        </p>
        <h1 className={`font-black tracking-tighter leading-[0.9] ${isProblem(status) ? 'text-5xl sm:text-7xl' : 'text-[clamp(3.5rem,17vw,8.5rem)]'}`}>
          {title}
        </h1>
        <p className="mt-8 max-w-xl text-lg text-zinc-500 leading-relaxed">{message}</p>

        {status === 'verifying' && (
          <div className="mt-12 h-0.5 bg-zinc-200 overflow-hidden">
            <Motion.div
              className="h-full w-1/3 bg-zinc-900"
              animate={{ x: ['-100%', '300%'] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
        )}

        {status === 'success' && (
          <>
            {orderData?.orders?.length > 0 && (
              <dl className="mt-12 border-t-2 border-zinc-900">
                {orderData.orders.map((order) => (
                  <div key={order.orderNumber} className="flex flex-wrap items-center justify-between gap-2 py-5 border-b border-zinc-200">
                    <dt className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Order number</dt>
                    <dd className="font-mono font-bold break-all">{order.orderNumber}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-12">
              <button onClick={() => navigate(orderPath)} className={primary}>
                {trackingToken ? 'Track order' : 'View orders'}
              </button>
              <p className="mt-4 text-xs font-medium text-zinc-400">Taking you there now.</p>
            </div>
          </>
        )}

        {isProblem(status) && (
          <div className="mt-12 flex flex-col sm:flex-row gap-4">
            {status === 'failed' && searchParams.get('reference') && (
              <button onClick={() => window.location.reload()} className={primary}>Check again</button>
            )}
            <button
              onClick={() => navigate(shopSlug ? shopPath(shopSlug, '/cart') : '/orders')}
              className={status === 'failed' ? secondary : primary}
            >
              {shopSlug ? 'Return to cart' : 'Find my order'}
            </button>
          </div>
        )}
      </Motion.div>
    </main>
  );
}
