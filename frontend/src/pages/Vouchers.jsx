import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import useShopMap from '../hooks/useShopMap';
import ProductList from './ProductList.jsx';

function formatPrice(value) {
  return Number(value || 0).toLocaleString('vi-VN', { style: 'currency', currency: 'VND' });
}

export default function Vouchers() {
  const [vouchers, setVouchers] = useState([]);
  const [status, setStatus] = useState('loading');
  const shopMap = useShopMap();

  useEffect(() => {
    let cancelled = false;
    api
      .get('/vouchers/active')
      .then((res) => {
        if (cancelled) return;
        setVouchers(Array.isArray(res.data) ? res.data : []);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <section className="container page-section">
        <div className="section-header">
          <div>
            <h2>Mã giảm giá</h2>
            <p className="muted">Chọn mã ở bước thanh toán để được giảm giá.</p>
          </div>
        </div>
        {status === 'loading' && <p className="muted">Đang tải mã giảm giá...</p>}
        {status === 'error' && <p className="muted">Không tải được mã giảm giá. Vui lòng thử lại sau.</p>}
        {status === 'ready' && vouchers.length === 0 && (
          <p className="muted">Hiện chưa có mã giảm giá nào.</p>
        )}
        <div className="voucher-grid">
          {vouchers.map((voucher) => {
            const isShop = voucher.type === 'shop';
            return (
              <article key={voucher.code} className="voucher-card">
                <span className="muted">
                  {isShop ? shopMap.get(voucher.shopId)?.name || 'Mã của shop' : 'Toàn sàn'}
                </span>
                <strong>{voucher.code}</strong>
                <span>{voucher.name}</span>
                <span>
                  Giảm {voucher.discountValue}%
                  {voucher.maxDiscountAmount > 0 && `, tối đa ${formatPrice(voucher.maxDiscountAmount)}`}
                </span>
                <small className="muted">
                  {voucher.minOrderAmount > 0 ? `Đơn từ ${formatPrice(voucher.minOrderAmount)}` : 'Mọi giá trị đơn'}
                  {` · Còn ${voucher.remaining} lượt · HSD ${new Date(voucher.endAt).toLocaleDateString('vi-VN')}`}
                </small>
                <Link to={isShop ? `/shop/${voucher.shopId}` : '/products'} className="btn btn-outline">
                  {isShop ? 'Xem sản phẩm của shop' : 'Mua sắm ngay'}
                </Link>
              </article>
            );
          })}
        </div>
      </section>
      <ProductList onSale />
    </>
  );
}
