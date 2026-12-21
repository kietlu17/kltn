// The PDFs are copies of the crawled articles in output/pdf/shopee-help, served from public/policies.
const policies = [
  { file: 'chinh-sach-bao-mat.pdf', title: 'Chính sách bảo mật' },
  { file: 'quy-dinh-tra-hang-hoan-tien.pdf', title: 'Quy định chung về trả hàng/hoàn tiền' },
  { file: 'tra-hang-do-doi-y.pdf', title: 'Trả hàng do đổi ý/không còn nhu cầu' },
  { file: 'san-pham-han-che-tra-hang.pdf', title: 'Sản phẩm hạn chế trả hàng' },
  { file: 'chinh-sach-bao-hanh.pdf', title: 'Chính sách bảo hành sản phẩm' },
  { file: 'quy-dinh-chat.pdf', title: 'Quy định về chat và các hình phạt tương ứng' },
  { file: 'quy-dinh-hinh-dai-dien.pdf', title: 'Quy định về hình đại diện của người dùng' }
];

export default function Terms() {
  return (
    <div className="container page-section">
      <div className="card">
        <h2>Điều khoản và chính sách</h2>
        <p className="muted">
          Nội dung được thu thập từ help.shopee.vn, dùng cho mục đích học tập. Chọn một mục để mở file PDF.
        </p>
        <ul className="policy-list">
          {policies.map(({ file, title }) => (
            <li key={file}>
              <a href={`/policies/${file}`} target="_blank" rel="noreferrer">
                <span>{title}</span>
                <span className="muted">PDF</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
