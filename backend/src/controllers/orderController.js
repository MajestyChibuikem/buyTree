const db = require('../config/database');
const { decodeEmail } = require('../utils/trackingToken');
const paymentService = require('../services/paymentService');

// Start checkout: price the cart on the server and initialize a Paystack payment.
const createOrder = async (req, res) => {
  try {
    const data = await paymentService.initializeCheckout({
      userId: req.user ? req.user.id : null,
      orders: req.body.orders,
      deliveryDetails: req.body.deliveryDetails,
    });
    res.json({ success: true, message: 'Payment initialized', data });
  } catch (error) {
    if (error instanceof paymentService.CheckoutError) {
      return res.status(error.status).json({ success: false, message: error.message, code: error.code });
    }
    console.error('Create order error:', error);
    res.status(500).json({ success: false, message: 'Failed to create order' });
  }
};

// Buyer's browser returns from Paystack: verify the payment and create the order.
// The webhook does the same; whichever arrives first creates it, the other just reads it.
const verifyPayment = async (req, res) => {
  try {
    const { reference } = req.params;
    const result = await paymentService.completePayment(reference);

    switch (result.outcome) {
      case 'completed':
        return res.json({
          success: true,
          message: 'Payment verified and orders created',
          data: { orders: result.orders, reference },
        });
      case 'needs_refund':
        return res.status(409).json({ success: false, code: 'NEEDS_REFUND', message: result.message });
      case 'unknown_reference':
        return res.status(404).json({ success: false, message: 'Payment not found' });
      default:
        return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }
  } catch (error) {
    console.error('Verify payment error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify payment' });
  }
};

// Get user's orders
const getUserOrders = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await db.query(
      `SELECT
        o.id, o.order_number, o.total_amount, o.status, o.payment_status,
        o.delivery_name, o.delivery_phone, o.delivery_address,
        o.estimated_delivery_date, o.created_at,
        s.shop_name, s.shop_slug
      FROM orders o
      JOIN sellers s ON o.seller_id = s.id
      WHERE o.buyer_id = $1
      ORDER BY o.created_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get user orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders',
      error: error.message,
    });
  }
};

// Get user's orders filtered by shop
const getUserOrdersByShop = async (req, res) => {
  try {
    const userId = req.user.id;
    const { shopSlug } = req.params;

    // Validate shop exists
    const shopResult = await db.query(
      'SELECT id FROM sellers WHERE shop_slug = $1',
      [shopSlug]
    );

    if (shopResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Shop not found',
      });
    }

    const shopId = shopResult.rows[0].id;

    // Get orders for this shop only
    const result = await db.query(
      `SELECT
        o.id, o.order_number, o.total_amount, o.status, o.payment_status,
        o.delivery_name, o.delivery_phone, o.delivery_address,
        o.estimated_delivery_date, o.created_at,
        s.shop_name, s.shop_slug
      FROM orders o
      JOIN sellers s ON o.seller_id = s.id
      WHERE o.buyer_id = $1 AND o.seller_id = $2
      ORDER BY o.created_at DESC`,
      [userId, shopId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get user orders by shop error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders',
      error: error.message,
    });
  }
};

// Get single order details
const getOrderDetails = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;

    // Get order
    const orderResult = await db.query(
      `SELECT
        o.*, s.shop_name, s.shop_slug
      FROM orders o
      JOIN sellers s ON o.seller_id = s.id
      WHERE o.id = $1 AND o.buyer_id = $2`,
      [orderId, userId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = orderResult.rows[0];

    // Get order items with review check
    const itemsResult = await db.query(
      `SELECT
        oi.*, p.image_urls,
        CASE WHEN r.id IS NOT NULL THEN true ELSE false END as has_review
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      LEFT JOIN reviews r ON oi.order_id = r.order_id AND oi.product_id = r.product_id
      WHERE oi.order_id = $1`,
      [orderId]
    );

    order.items = itemsResult.rows;

    res.json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error('Get order details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch order details',
      error: error.message,
    });
  }
};

// Get seller's orders
const getSellerOrders = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    const result = await db.query(
      `SELECT
        o.id, o.order_number, o.total_amount, o.platform_fee, o.seller_amount, o.status, o.payment_status,
        o.delivery_name, o.delivery_phone, o.delivery_address, o.notes,
        o.estimated_delivery_date, o.created_at,
        COALESCE(u.first_name, o.delivery_name) AS first_name,
        COALESCE(u.last_name, '') AS last_name,
        COALESCE(u.email, o.buyer_email) AS email,
        (o.buyer_id IS NULL) AS is_guest,
        COALESCE((
          SELECT json_agg(json_build_object(
                   'product_id', oi.product_id,
                   'product_name', oi.product_name,
                   'product_price', oi.product_price,
                   'product_image', p.image_urls[1],
                   'quantity', oi.quantity,
                   'subtotal', oi.subtotal
                 ) ORDER BY oi.id)
          FROM order_items oi
          LEFT JOIN products p ON p.id = oi.product_id
          WHERE oi.order_id = o.id
        ), '[]'::json) AS items
      FROM orders o
      LEFT JOIN users u ON o.buyer_id = u.id
      WHERE o.seller_id = $1 AND o.payment_status = 'paid'
      ORDER BY o.created_at DESC`,
      [sellerId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get seller orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders',
      error: error.message,
    });
  }
};

// Update order status (seller only) - ENHANCED with workflow validation
const updateOrderStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId} = req.params;
    const { status, notes } = req.body;

    // Define valid status transitions for workflow enforcement
    // Note: Cancellation removed until Paystack refund integration is complete
    const statusWorkflow = {
      'pending': ['processing'],
      'processing': ['ready_for_pickup'],
      'ready_for_pickup': ['in_transit'],
      'in_transit': ['delivered'],
      'delivered': [], // Terminal state
      'cancelled': [], // Terminal state (not reachable by sellers for now)
    };

    // Validate status
    const validStatuses = ['pending', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Valid statuses: ' + validStatuses.join(', '),
      });
    }

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Lock the order row so two quick clicks can't both pass the workflow check.
    const outcome = await db.withTransaction(async (client) => {
      const orderResult = await client.query(
        'SELECT * FROM orders WHERE id = $1 AND seller_id = $2 FOR UPDATE',
        [orderId, sellerId]
      );
      if (orderResult.rows.length === 0) {
        return { status: 404, body: { success: false, message: 'Order not found' } };
      }
      const order = orderResult.rows[0];

      const allowedTransitions = statusWorkflow[order.status] || [];
      if (!allowedTransitions.includes(status)) {
        return {
          status: 400,
          body: {
            success: false,
            message: `Cannot change status from "${order.status}" to "${status}". Allowed transitions: ${allowedTransitions.join(', ') || 'none (terminal state)'}`,
          },
        };
      }

      const result = await client.query(
        `UPDATE orders
         SET status = $1::varchar,
             ready_for_pickup_at = CASE WHEN $1::varchar = 'ready_for_pickup' THEN CURRENT_TIMESTAMP ELSE ready_for_pickup_at END,
             shipped_at = CASE WHEN $1::varchar = 'in_transit' THEN CURRENT_TIMESTAMP ELSE shipped_at END,
             delivered_at = CASE WHEN $1::varchar = 'delivered' THEN CURRENT_TIMESTAMP ELSE delivered_at END,
             payout_date = CASE WHEN $1::varchar = 'delivered' THEN CURRENT_TIMESTAMP + INTERVAL '1 day' ELSE payout_date END,
             payout_status = CASE WHEN $1::varchar = 'delivered' THEN 'scheduled' ELSE payout_status END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2 AND seller_id = $3
         RETURNING *`,
        [status, orderId, sellerId]
      );

      await client.query(
        `INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, notes)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, order.status, status, userId, notes || null]
      );

      return { status: 200, updatedOrder: result.rows[0] };
    });

    if (outcome.status !== 200) {
      return res.status(outcome.status).json(outcome.body);
    }

    // After COMMIT: an email failure must not undo the status change.
    if (['ready_for_pickup', 'in_transit', 'delivered'].includes(status)) {
      const emailService = require('../services/emailService');
      emailService
        .sendOrderStatusUpdate(outcome.updatedOrder)
        .catch((error) => console.error('Status email failed:', error.message));
    }

    res.json({
      success: true,
      message: 'Order status updated successfully',
      data: outcome.updatedOrder,
    });
  } catch (error) {
    console.error('Update order status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update order status',
      error: error.message,
    });
  }
};

// Get seller dashboard summary (performance optimized)
const getSellerDashboardSummary = async (req, res) => {
  try {
    const userId = req.user.id;

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Get summary from materialized view
    const summaryResult = await db.query(
      'SELECT * FROM seller_order_dashboard_summary WHERE seller_id = $1',
      [sellerId]
    );

    const summary = summaryResult.rows[0] || {
      seller_id: sellerId,
      pending_orders: 0,
      processing_orders: 0,
      ready_for_pickup_orders: 0,
      in_transit_orders: 0,
      delivered_orders: 0,
      cancelled_orders: 0,
      orders_last_24h: 0,
      orders_last_7days: 0,
      revenue_last_30days: 0,
      total_payouts_completed: 0,
      pending_payouts: 0,
    };

    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error('Get seller dashboard summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard summary',
      error: error.message,
    });
  }
};

// Get orders by status for seller (with pagination and filtering)
const getSellerOrdersByStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const { status } = req.params;
    const { page = 1, limit = 20, search } = req.query;

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Build query
    const query = `
      SELECT
        o.id, o.order_number, o.total_amount, o.seller_amount, o.status, o.payment_status,
        o.delivery_name, o.delivery_phone, o.delivery_address, o.notes,
        o.estimated_delivery_date, o.created_at, o.ready_for_pickup_at, o.shipped_at, o.delivered_at,
        o.cancellation_deadline, o.payout_date, o.payout_status,
        COALESCE(u.first_name, o.delivery_name) AS first_name,
        COALESCE(u.last_name, '') AS last_name,
        COALESCE(u.email, o.buyer_email) AS email,
        COALESCE(u.phone, o.delivery_phone) AS phone,
        (o.buyer_id IS NULL) AS is_guest,
        (SELECT json_agg(json_build_object(
          'id', oi.id,
          'product_name', oi.product_name,
          'product_price', oi.product_price,
          'quantity', oi.quantity,
          'subtotal', oi.subtotal
        ))
        FROM order_items oi
        WHERE oi.order_id = o.id
        ) as items
      FROM orders o
      LEFT JOIN users u ON o.buyer_id = u.id
      WHERE o.seller_id = $1 AND o.payment_status = 'paid'
    `;

    const params = [sellerId];
    let filters = '';

    // Filter by status if not 'all'
    if (status !== 'all') {
      params.push(status);
      filters += ` AND o.status = $${params.length}`;
    }

    // Search by order number, buyer name (account or delivery name) or email
    if (search) {
      params.push(`%${search}%`);
      const n = params.length;
      filters += ` AND (o.order_number ILIKE $${n}
                     OR o.delivery_name ILIKE $${n}
                     OR CONCAT(u.first_name, ' ', u.last_name) ILIKE $${n}
                     OR COALESCE(u.email, o.buyer_email) ILIKE $${n})`;
    }

    const pageNum = Math.max(1, parseInt(page) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit) || 20));

    const result = await db.query(
      `${query}${filters} ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (pageNum - 1) * pageSize]
    );

    // Same joins and filters as the list, so the total matches what's shown.
    const countResult = await db.query(
      `SELECT COUNT(*) FROM orders o
       LEFT JOIN users u ON o.buyer_id = u.id
       WHERE o.seller_id = $1 AND o.payment_status = 'paid'${filters}`,
      params
    );
    const totalOrders = parseInt(countResult.rows[0].count);

    res.json({
      success: true,
      data: {
        orders: result.rows,
        pagination: {
          page: pageNum,
          limit: pageSize,
          total: totalOrders,
          pages: Math.ceil(totalOrders / pageSize),
        },
      },
    });
  } catch (error) {
    console.error('Get seller orders by status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders',
      error: error.message,
    });
  }
};

// Add seller note to order
const addSellerNote = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const { note } = req.body;

    if (!note || note.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Note cannot be empty',
      });
    }

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Verify order belongs to seller
    const orderCheck = await db.query(
      'SELECT id FROM orders WHERE id = $1 AND seller_id = $2',
      [orderId, sellerId]
    );

    if (orderCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    // Insert note
    const result = await db.query(
      `INSERT INTO order_seller_notes (order_id, seller_id, note, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [orderId, sellerId, note.trim(), userId]
    );

    res.json({
      success: true,
      message: 'Note added successfully',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Add seller note error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add note',
      error: error.message,
    });
  }
};

// Get seller notes for an order
const getSellerNotes = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;

    // Get seller ID
    const sellerResult = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (sellerResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a seller',
      });
    }

    const sellerId = sellerResult.rows[0].id;

    // Get notes
    const result = await db.query(
      `SELECT n.*, u.first_name, u.last_name
       FROM order_seller_notes n
       JOIN users u ON n.created_by = u.id
       WHERE n.order_id = $1 AND n.seller_id = $2
       ORDER BY n.created_at DESC`,
      [orderId, sellerId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get seller notes error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notes',
      error: error.message,
    });
  }
};

// Get order status history
const getOrderStatusHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;

    // Check if user is buyer or seller of this order
    const orderCheck = await db.query(
      `SELECT o.*, s.user_id as seller_user_id
       FROM orders o
       JOIN sellers s ON o.seller_id = s.id
       WHERE o.id = $1 AND (o.buyer_id = $2 OR s.user_id = $2)`,
      [orderId, userId]
    );

    if (orderCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found or access denied',
      });
    }

    // Get status history
    const result = await db.query(
      `SELECT h.*, u.first_name, u.last_name
       FROM order_status_history h
       LEFT JOIN users u ON h.changed_by = u.id
       WHERE h.order_id = $1
       ORDER BY h.created_at ASC`,
      [orderId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get order status history error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch order history',
      error: error.message,
    });
  }
};

// Buyer confirms delivery: in_transit -> delivered, atomically. Returns the updated
// order, or null if it was no longer in transit (e.g. a double click).
const markDeliveredByBuyer = async (orderId, changedBy, note) => {
  const updated = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE orders
       SET status = 'delivered',
           delivered_at = CURRENT_TIMESTAMP,
           payout_date = CURRENT_TIMESTAMP + INTERVAL '1 day',
           payout_status = 'scheduled',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND status = 'in_transit'
       RETURNING *`,
      [orderId]
    );
    if (rows.length === 0) return null;
    await client.query(
      `INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, notes)
       VALUES ($1, 'in_transit', 'delivered', $2, $3)`,
      [orderId, changedBy, note]
    );
    return rows[0];
  });

  if (updated) {
    const emailService = require('../services/emailService');
    emailService.sendOrderStatusUpdate(updated).catch((error) => console.error('Delivery email failed:', error.message));
  }
  return updated;
};

// Buyer confirms delivery
const confirmDelivery = async (req, res) => {
  try {
    const userId = req.user.id;
    const { orderId } = req.params;
    const { rating, feedback } = req.body; // Optional

    // Get order
    const orderResult = await db.query(
      'SELECT * FROM orders WHERE id = $1 AND buyer_id = $2',
      [orderId, userId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = orderResult.rows[0];

    // Check if already delivered
    if (order.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: 'Order already marked as delivered',
      });
    }

    // Check if order is in transit
    if (order.status !== 'in_transit') {
      return res.status(400).json({
        success: false,
        message: 'Order must be in transit before confirming delivery',
      });
    }

    const updated = await markDeliveredByBuyer(order.id, userId, feedback || 'Buyer confirmed delivery');
    if (!updated) {
      return res.status(409).json({ success: false, message: 'Order status changed; please refresh' });
    }

    res.json({
      success: true,
      message: 'Delivery confirmed successfully',
    });
  } catch (error) {
    console.error('Confirm delivery error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to confirm delivery',
      error: error.message,
    });
  }
};

// Get order details by tracking token (public endpoint)
const getOrderByTrackingToken = async (req, res) => {
  try {
    const { trackingToken } = req.params;

    if (!trackingToken) {
      return res.status(400).json({
        success: false,
        message: 'Tracking token is required',
      });
    }

    // Fetch order details
    const orderResult = await db.query(
      `SELECT
        o.id, o.order_number, o.total_amount, o.platform_fee, o.seller_amount,
        o.status, o.payment_status, o.delivery_name, o.delivery_phone, o.delivery_address,
        o.estimated_delivery_date, o.notes, o.delivered_at, o.created_at, o.buyer_email,
        o.tracking_token, s.shop_name, s.shop_slug
      FROM orders o
      JOIN sellers s ON o.seller_id = s.id
      WHERE o.tracking_token = $1`,
      [trackingToken]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = orderResult.rows[0];

    // Fetch order items with review check
    const itemsResult = await db.query(
      `SELECT
        oi.id, oi.product_id, oi.product_name, oi.product_price,
        oi.quantity, oi.subtotal, p.image_urls,
        CASE WHEN r.id IS NOT NULL THEN true ELSE false END as has_review
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      LEFT JOIN reviews r ON oi.order_id = r.order_id AND oi.product_id = r.product_id
      WHERE oi.order_id = $1`,
      [order.id]
    );

    order.items = itemsResult.rows;

    // Decode email from tracking token or use order's buyer_email to fetch order history
    let buyerEmail = order.buyer_email;
    if (trackingToken.includes('-')) {
      const parts = trackingToken.split('-');
      const hexEmail = parts[parts.length - 1];
      const decoded = decodeEmail(hexEmail);
      if (decoded && decoded.includes('@')) {
        buyerEmail = decoded;
      }
    }

    let orderHistory = [];
    if (buyerEmail) {
      const historyResult = await db.query(
        `SELECT
          o.id, o.order_number, o.total_amount, o.status, o.created_at, o.tracking_token, s.shop_name
         FROM orders o
         JOIN sellers s ON o.seller_id = s.id
         WHERE o.buyer_email = $1
         ORDER BY o.created_at DESC`,
        [buyerEmail.toLowerCase().trim()]
      );
      orderHistory = historyResult.rows;
    }

    res.json({
      success: true,
      data: {
        order,
        history: orderHistory,
      },
    });
  } catch (error) {
    console.error('Get order by tracking token error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch order details',
      error: error.message,
    });
  }
};

// Confirm delivery by tracking token (guest/public)
const confirmDeliveryByToken = async (req, res) => {
  try {
    const { trackingToken } = req.params;
    const { feedback } = req.body;

    if (!trackingToken) {
      return res.status(400).json({
        success: false,
        message: 'Tracking token is required',
      });
    }

    // Get order
    const orderResult = await db.query(
      'SELECT * FROM orders WHERE tracking_token = $1',
      [trackingToken]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = orderResult.rows[0];

    // Check if already delivered
    if (order.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: 'Order already marked as delivered',
      });
    }

    // Check if order is in transit
    if (order.status !== 'in_transit') {
      return res.status(400).json({
        success: false,
        message: 'Order must be in transit before confirming delivery',
      });
    }

    const updated = await markDeliveredByBuyer(order.id, null, feedback || 'Guest buyer confirmed delivery');
    if (!updated) {
      return res.status(409).json({ success: false, message: 'Order status changed; please refresh' });
    }

    res.json({
      success: true,
      message: 'Delivery confirmed successfully',
    });
  } catch (error) {
    console.error('Confirm delivery by token error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to confirm delivery',
      error: error.message,
    });
  }
};

// File guest dispute by order tracking token
const createDisputeByToken = async (req, res) => {
  try {
    const { trackingToken } = req.params;
    const { disputeType, description, evidenceUrls } = req.body;

    if (!trackingToken || !disputeType || !description) {
      return res.status(400).json({
        success: false,
        message: 'trackingToken, disputeType, and description are required',
      });
    }

    // Get order and verify it's eligible for dispute
    const orderResult = await db.query(
      `SELECT id, seller_id, buyer_id, status, can_dispute, delivered_at
       FROM orders
       WHERE tracking_token = $1`,
      [trackingToken]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = orderResult.rows[0];

    if (!order.can_dispute) {
      return res.status(403).json({
        success: false,
        message: 'This order is not eligible for a dispute',
      });
    }

    // Check no existing dispute for this order
    const existing = await db.query('SELECT id FROM disputes WHERE order_id = $1', [order.id]);
    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'A dispute already exists for this order',
      });
    }

    // Insert dispute (buyer_id can be null for guests)
    const result = await db.query(
      `INSERT INTO disputes (order_id, buyer_id, seller_id, dispute_type, description, evidence_urls)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [order.id, order.buyer_id || null, order.seller_id, disputeType, description, evidenceUrls || null]
    );

    const dispute = result.rows[0];

    // Fire-and-forget: triage the dispute with AI
    const aiService = require('../services/aiService');
    setImmediate(() => {
      aiService.triageDispute(dispute.id).catch(() => {});
    });

    res.status(201).json({
      success: true,
      message: 'Dispute filed successfully',
      data: { dispute },
    });
  } catch (error) {
    console.error('Create dispute by token error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to file dispute',
      error: error.message,
    });
  }
};

module.exports = {
  createOrder,
  verifyPayment,
  getUserOrders,
  getUserOrdersByShop,
  getOrderDetails,
  getSellerOrders,
  updateOrderStatus,
  getSellerDashboardSummary,
  getSellerOrdersByStatus,
  addSellerNote,
  getSellerNotes,
  getOrderStatusHistory,
  confirmDelivery,
  getOrderByTrackingToken,
  confirmDeliveryByToken,
  createDisputeByToken,
};
