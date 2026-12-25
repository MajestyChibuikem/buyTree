import { useState, useEffect } from 'react';
import { reviewService } from '../../services/api';
import { useShopAccount } from '../../context/ShopAccountContext';
import { useShopContext } from '../../context/ShopContext';
import { formatDate } from '../../utils/format';

export default function ReviewList({ productId }) {
  const { shopSlug } = useShopContext();
  const { customer } = useShopAccount();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ratingBreakdown, setRatingBreakdown] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [filters, setFilters] = useState({ rating: '', sort: 'recent' });

  useEffect(() => {
    fetchReviews();
  }, [productId, filters, pagination.page]);

  const fetchReviews = async () => {
    try {
      setLoading(true);
      const params = {
        page: pagination.page,
        limit: 10,
        ...filters,
      };

      const response = await reviewService.getProductReviews(productId, params);
      setReviews(response.data.reviews);
      setPagination(response.data.pagination);
      setRatingBreakdown(response.data.ratingBreakdown);
    } catch (error) {
      console.error('Failed to fetch reviews:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkHelpful = async (reviewId) => {
    if (!customer) {
      alert('Please login to mark reviews as helpful');
      return;
    }

    try {
      await reviewService.markReviewHelpful(shopSlug, reviewId);
      // Refresh reviews
      fetchReviews();
    } catch (error) {
      console.error('Failed to mark review as helpful:', error);
      alert('Failed to mark review as helpful');
    }
  };

  const handleRatingFilter = (rating) => {
    setFilters({ ...filters, rating: rating === filters.rating ? '' : rating });
    setPagination({ ...pagination, page: 1 });
  };

  const handleSortChange = (sort) => {
    setFilters({ ...filters, sort });
    setPagination({ ...pagination, page: 1 });
  };

  const renderStars = (rating) => {
    return [...Array(5)].map((_, index) => (
      <svg
        key={index}
        className={`w-5 h-5 ${index < rating ? 'text-cinematic-dark' : 'text-zinc-200'}`}
        fill="currentColor"
        viewBox="0 0 20 20"
      >
        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
      </svg>
    ));
  };

  const totalReviews = ratingBreakdown.reduce((sum, item) => sum + parseInt(item.count), 0);
  const averageRating = totalReviews > 0
    ? (ratingBreakdown.reduce((sum, item) => sum + (parseInt(item.rating) * parseInt(item.count)), 0) / totalReviews).toFixed(1)
    : 0;

  if (loading && reviews.length === 0) {
    return (
      <div className="py-12 flex justify-center" role="status" aria-label="Loading reviews">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Rating Summary */}
      <div>
        <h3 className="text-sm font-black uppercase tracking-widest text-zinc-900 border-b-2 border-zinc-900 pb-4 mb-8">Customer Reviews</h3>

        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-8 sm:gap-12 items-center">
          {/* Average Rating */}
          <div>
            <div className="text-7xl font-black tracking-tighter leading-none text-zinc-900">{averageRating}</div>
            <div className="flex items-center mt-4 mb-2">{renderStars(Math.round(averageRating))}</div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
            </p>
          </div>

          {/* Rating Breakdown */}
          <div>
            {[5, 4, 3, 2, 1].map((rating) => {
              const count = ratingBreakdown.find((r) => parseInt(r.rating) === rating)?.count || 0;
              const percentage = totalReviews > 0 ? (count / totalReviews) * 100 : 0;

              return (
                <button
                  key={rating}
                  onClick={() => handleRatingFilter(rating.toString())}
                  className={`flex items-center gap-3 w-full hover:bg-zinc-50 px-2 py-2.5 transition-colors ${
                    filters.rating === rating.toString() ? 'bg-zinc-100' : ''
                  }`}
                >
                  <span className="text-xs font-bold text-zinc-900 w-12 text-left">{rating} star</span>
                  <div className="flex-1 h-1.5 bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full bg-cinematic-dark"
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                  <span className="text-xs font-bold text-zinc-500 w-8 text-right">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters and Sort */}
        {totalReviews > 0 && <div className="mt-8 flex flex-wrap items-center gap-4">
          <select
            aria-label="Sort reviews"
            value={filters.sort}
            onChange={(e) => handleSortChange(e.target.value)}
            className="py-2 pr-6 bg-transparent border-b-2 border-zinc-200 focus:outline-none focus:border-zinc-900 text-sm font-bold text-zinc-900"
          >
            <option value="recent">Most Recent</option>
            <option value="helpful">Most Helpful</option>
            <option value="rating_high">Highest Rating</option>
            <option value="rating_low">Lowest Rating</option>
          </select>

          {filters.rating && (
            <button
              onClick={() => handleRatingFilter(filters.rating)}
              className="px-3 py-1 bg-zinc-900 text-white text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 transition-colors"
            >
              {filters.rating} stars
              <span className="font-black text-xs">×</span>
            </button>
          )}
        </div>}
      </div>

      {/* Reviews List */}
      {reviews.length === 0 ? (
        <p className="border-t border-zinc-200 pt-8 text-zinc-500">
          {filters.rating ? `No ${filters.rating}-star reviews yet.` : 'No reviews yet. Be the first to review this product.'}
        </p>
      ) : (
        <div className="border-t border-zinc-200">
          {reviews.map((review) => (
            <div key={review.id} className="py-8 border-b border-zinc-200">
              {/* Review Header */}
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="font-bold text-zinc-900">
                      {review.reviewer_name || 'Guest'}
                    </span>
                    {review.is_verified_purchase && (
                      <span className="px-2 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-600 text-[9px] font-black uppercase tracking-wider">
                        Verified Purchase
                      </span>
                    )}
                  </div>
                  <div className="flex">{renderStars(review.rating)}</div>
                </div>
                <span className="shrink-0 text-xs font-medium text-zinc-500">
                  {formatDate(review.created_at)}
                </span>
              </div>

              {/* Review Content */}
              {review.title && <p className="text-lg font-black tracking-tight text-zinc-900 mb-1">{review.title}</p>}
              {review.comment && (
                <p className="text-zinc-600 leading-relaxed mb-4">{review.comment}</p>
              )}

              {/* Review Images */}
              {review.images && review.images.length > 0 && (
                <div className="flex gap-2 mb-3 overflow-x-auto">
                  {review.images.map((image, index) => (
                    <img
                      key={index}
                      src={image}
                      alt={`Review ${index + 1}`}
                      className="w-24 h-24 object-cover"
                    />
                  ))}
                </div>
              )}

              {/* Seller Response */}
              {review.seller_response && (
                <div className="mt-4 ml-4 sm:ml-6 p-5 bg-zinc-50 border-l-2 border-zinc-900">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-900">Reply from the shop</span>
                    <span className="text-xs font-medium text-zinc-500">
                      {formatDate(review.seller_response_at)}
                    </span>
                  </div>
                  <p className="text-zinc-600 leading-relaxed">{review.seller_response}</p>
                </div>
              )}

              {/* Helpful Button */}
              <div className="mt-4 flex items-center gap-4">
                <button
                  onClick={() => handleMarkHelpful(review.id)}
                  className={`flex items-center gap-1.5 text-xs font-bold transition-colors ${
                    review.marked_helpful_by_user
                      ? 'text-cinematic-dark'
                      : 'text-zinc-500 enabled:hover:text-zinc-900'
                  }`}
                  disabled={!customer}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"
                    />
                  </svg>
                  Helpful ({review.helpful_count})
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex justify-between items-center gap-2">
          <button
            onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
            disabled={pagination.page === 1}
            className="px-6 py-3 border-2 border-zinc-900 text-[10px] font-black uppercase tracking-widest transition-colors enabled:hover:bg-zinc-900 enabled:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-xs font-bold text-zinc-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
            disabled={pagination.page === pagination.totalPages}
            className="px-6 py-3 border-2 border-zinc-900 text-[10px] font-black uppercase tracking-widest transition-colors enabled:hover:bg-zinc-900 enabled:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
