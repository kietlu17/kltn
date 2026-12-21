const sections = [
  {
    title: 'Dành cho người mua',
    items: [
      'Tìm kiếm sản phẩm, xem cửa hàng và đánh giá, thêm vào giỏ hàng.',
      'Đặt hàng với mã giảm giá, thanh toán khi nhận hàng (COD), quét mã QR qua SePay hoặc dùng ví (có nạp và rút tiền).',
      'Theo dõi đơn hàng, gửi khiếu nại, đánh giá sản phẩm và chat với người bán.'
    ]
  },
  {
    title: 'Dành cho người bán',
    items: [
      'Quản lý sản phẩm, tồn kho và mã giảm giá của shop.',
      'Xác nhận đơn, bàn giao cho đơn vị vận chuyển và trả lời khách hàng.',
      'Theo dõi doanh thu và tình hình đơn hàng của shop.'
    ]
  },
  {
    title: 'Dành cho quản trị viên',
    items: [
      'Quản lý người dùng, duyệt và ẩn/hiện sản phẩm trên sàn.',
      'Quản lý mã giảm giá của sàn và xử lý khiếu nại, hoàn tiền.'
    ]
  },
  {
    title: 'Trợ lý mua sắm AI',
    items: [
      'Tư vấn và gợi ý sản phẩm qua hội thoại tiếng Việt, dựa trên hàng đang có trên sàn.',
      'Tìm sản phẩm tương tự từ hình ảnh.',
      'Trả lời câu hỏi về chính sách mua hàng, đổi trả và bảo hành.'
    ]
  },
  {
    title: 'Công nghệ sử dụng',
    items: [
      'Giao diện: React và Vite.',
      'Backend: các microservice Node.js/Express phía sau một API Gateway, trao đổi sự kiện qua Kafka.',
      'Dữ liệu: MongoDB, PostgreSQL và MinIO để lưu hình ảnh.',
      'Trợ lý AI: Python, mô hình Gemini và cơ sở dữ liệu vector Qdrant.',
      'Triển khai bằng Docker.'
    ]
  }
];

export default function About() {
  return (
    <div className="container page-section">
      <div className="card about">
        <h2>Giới thiệu</h2>
        <p>Đây là đồ án của Nguyễn Thành Kiệt và Trần Quang Vinh.</p>
        <p>
          Shopee Lite là sàn thương mại điện tử nhiều người bán, được xây dựng theo kiến trúc microservices.
          Hệ thống mô phỏng trọn vẹn quá trình mua bán trực tuyến, từ tìm sản phẩm, đặt hàng, thanh toán, giao
          hàng đến đối soát tiền cho người bán, và có trợ lý AI hỗ trợ mua sắm.
        </p>
        {sections.map(({ title, items }) => (
          <section key={title}>
            <h3>{title}</h3>
            <ul>
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ))}
        <p className="muted">
          Hệ thống phục vụ mục đích học tập, không thuộc Shopee. Khâu vận chuyển được giả lập.
        </p>
      </div>
    </div>
  );
}
