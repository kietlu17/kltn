# Câu hỏi phản biện và đáp án mẫu — Khóa luận Ecommerce Microservices

Tài liệu ôn tập trước buổi bảo vệ. Trọng tâm là **quy trình nghiệp vụ**, kèm một số câu về kiến trúc và chatbot. Đáp án viết theo giọng sinh viên trả lời giáo viên phản biện, và trả lời trung thực theo đúng code hiện tại.

Ký hiệu ⚠️ đánh dấu chỗ code đang có điểm yếu mà giáo viên đọc kỹ dễ bắt được. Với những câu này, đáp án theo 3 ý: (1) đây là giới hạn phạm vi có chủ đích, (2) rủi ro cụ thể là gì, (3) hướng sửa. Không chối.

## Các điểm cần lưu ý trước buổi bảo vệ

Những điểm sau là lỗi thật trong code. Nên sửa trước nếu còn thời gian, vì mỗi lỗi chỉ cần vài dòng:

| Mức độ | Vấn đề | Vị trí | Câu liên quan |
| --- | --- | --- | --- |
| Nghiêm trọng | Callback hãng vận chuyển `POST /orders/shipping/callback` công khai, không xác thực. Ai cũng có thể đánh dấu đơn "đã giao". | `api-gateway/server.js` (`PUBLIC_PATHS`), `order-service/src/routes/orderRoutes.js` | 26 |
| Nghiêm trọng | Endpoint nộp tiền COD `POST /payments/wallet/cod-remittances` công khai, không xác thực. | `api-gateway/server.js`, `wallet-service` | 26, 30 |
| Cao | Buyer hủy được đơn đang ở `shipped`. | `order-service/src/controllers/orderController.js` (`cancelOrder`) | 21 |
| Cao | Shop nhận `total_price` (giá sau giảm), nên shop đang gánh tiền của voucher sàn. | `wallet-service/src/services/settlementService.js` (`getSettlementAmount`) | 31 |
| Trung bình | Được đánh giá sản phẩm khi chưa nhận hàng (chỉ loại đơn `cancelled`). | `review-service/src/controllers/reviewController.js` (`hasPurchasedProduct`) | 39 |
| Trung bình | Bảng chuyển trạng thái của admin chỉ áp dụng cho đơn COD. | `orderController.js` (`updateAdminOrderStatus`) | 40 |
| Trung bình | Timeout thanh toán chuyển khoản dùng `setTimeout` và `Map` trong bộ nhớ, mất khi restart. | `payment-service/src/kafka/consumer.js` | 18 |
| Trung bình | Khiếu nại không có thời hạn. `reverseOrderSettlement` đã viết nhưng không có chỗ nào gọi. | `orderController.js` (`createDispute`), `wallet-service/src/services/shopFinanceService.js` | 22 |
| Thấp | Hàng giữ chỗ không có thời hạn hết hạn (đơn COD không được xác nhận giữ kho mãi). | `inventory-service` | 37 |
| Thấp | Order-service publish `order.created` trực tiếp, không qua Outbox. | `orderController.js` (`createOrder`) | 10 |

---

## 1. Tổng quan nghiệp vụ

### Câu 1. Hệ thống theo mô hình gì: B2C, hay sàn nhiều người bán (marketplace) như Shopee? Có những vai trò nào và mỗi vai trò làm được gì?

Hệ thống là sàn thương mại điện tử nhiều người bán, giống Shopee hay Tiki. Có 3 vai trò người dùng:

- **Buyer:** mua hàng, thanh toán, hủy đơn, khiếu nại, đánh giá, chat.
- **Seller:** quản lý shop, sản phẩm, tồn kho, voucher shop; xác nhận đơn, giao đơn cho vận chuyển; xem doanh thu và yêu cầu rút tiền.
- **Admin:** duyệt sản phẩm, ẩn/hiện sản phẩm, xử lý khiếu nại, quản lý người dùng, duyệt chi trả cho shop.

Ngoài ra có 2 tác nhân hệ thống bên ngoài: cổng thanh toán SePay và hãng vận chuyển (được giả lập).

### Câu 2. Hãy vẽ và giải thích vòng đời trạng thái đơn hàng. Mỗi lần chuyển trạng thái do ai hoặc sự kiện nào kích hoạt?

```
pending_payment → payment_processing → paid → confirmed → shipped → delivered → refund_processing → refunded
        │                 │
        └──── payment_failed ────→ cancelled
```

- Buyer đặt hàng, đơn ở `pending_payment`.
- Payment-service phát `payment.pending`, đơn chuyển sang `payment_processing`.
- Thanh toán thành công (sự kiện `payment.succeeded`), đơn chuyển sang `paid`. Lúc này kho và voucher được chốt (commit).
- Seller xác nhận, đơn sang `confirmed`. Seller giao cho vận chuyển.
- Hãng vận chuyển báo `picked_up` hoặc `in_transit`, đơn sang `shipped`. Hãng báo `delivered`, đơn sang `delivered` và bắt đầu đếm 15 ngày chờ đối soát.
- Nếu có khiếu nại được admin chấp nhận: `refund_processing`, rồi `refunded`.

Các nhánh lỗi: thanh toán thất bại hoặc hết hạn thì sang `payment_failed`, sau đó `cancelled`, và hệ thống tự bù trừ (trả kho, trả voucher, hoàn tiền nếu đã trừ).

Mọi bước chuyển giữa các service đều do sự kiện Kafka kích hoạt. Các bước có người thao tác (xác nhận đơn, hủy đơn, khiếu nại) đi qua REST và được phân quyền ở API Gateway.

### Câu 3. Tại sao luồng COD khác luồng thanh toán trước? Khi nào đơn COD được coi là đã thanh toán?

Với COD, tiền chưa đi qua sàn tại thời điểm đặt, nên không có trạng thái `paid`. Khi seller xác nhận, hệ thống chốt kho và voucher ngay, đơn đi thẳng `confirmed → shipped → delivered`.

Đơn COD được coi là đã thanh toán khi giao thành công **và** hãng vận chuyển nộp lại tiền thu hộ cho sàn. Lúc đó trạng thái đối soát chuyển từ `awaiting_cod_remittance` sang đã nhận tiền, và sàn mới trả tiền cho shop.

Code còn chủ động bỏ qua sự kiện `payment.succeeded` đối với đơn COD, để tránh đánh dấu `paid` quá sớm.

### Câu 4. ⚠️ Nền tảng kiếm tiền từ đâu?

Phiên bản hiện tại chưa cài đặt phí hoa hồng. Shop nhận đủ giá trị đơn. Nhóm xác định đây là ngoài phạm vi, vì trọng tâm là luồng tiền và tính nhất quán dữ liệu.

Kiến trúc đã sẵn chỗ để thêm: khi tạo bút toán đối soát cho shop, có thể tách thành 2 bút toán, `shop_settlement = total × (1 − tỉ lệ phí)` và `platform_fee = total × tỉ lệ phí`. Cách này phù hợp với sổ cái (ledger) bất biến đang dùng, và không cần sửa luồng đơn hàng.

### Câu 5. Nhóm đã khảo sát quy trình của sàn thật nào chưa? Quy trình của nhóm giống và khác họ ở đâu?

Nhóm tham khảo quy trình Shopee:

- **Giống:** mỗi shop một đơn, sàn giữ tiền đến khi giao xong rồi mới trả cho người bán, voucher shop và voucher sàn, có ví, có COD.
- **Khác:** chưa có phí sàn, đơn vị vận chuyển là giả lập, khiếu nại chưa có thời hạn và chưa hoàn tiền một phần.

---

## 2. Đặt hàng và checkout

### Câu 6. Tại sao mỗi đơn chỉ chứa sản phẩm của một shop? Giỏ có hàng của 3 shop thì tách đơn thế nào? Voucher và thanh toán chia ra sao?

Lý do: mỗi shop tự xác nhận và giao hàng độc lập, nên vòng đời đơn phải tách riêng. Đối soát tiền cũng tính theo từng shop.

Giỏ có hàng của 3 shop thì frontend tách thành 3 đơn. Mỗi đơn có voucher, thanh toán và mã tham chiếu trừ tiền riêng (`order:{id}:debit`). Như vậy ví bị trừ 3 lần, và mỗi lần trừ có thể bị hoàn độc lập.

Hạn chế: chưa có "đơn cha" để thanh toán gộp một lần, cũng chưa có voucher sàn chia tỉ lệ cho nhiều shop. Đây là hướng mở rộng.

### Câu 7. Checkout quote có TTL 10 phút. Nếu giá sản phẩm thay đổi trong lúc khách đang thanh toán thì đơn lấy giá nào? Giá được chốt ở đâu?

Hệ thống không tin giá do client gửi lên. Khi tạo đơn, order-service gọi lại product-service để lấy giá hiện tại (hàm `canonicalizeProducts` trong `order-service/src/services/commerceData.js`), đồng thời kiểm tra sản phẩm vẫn đang được duyệt và còn đủ hàng. Giá được lưu cố định vào trường `products` (JSONB) của đơn.

Checkout quote có hạn 10 phút (`CHECKOUT_QUOTE_TTL_SECONDS`), dùng để hiển thị và xác nhận. Nếu giá đã đổi thì đơn lấy giá tại thời điểm đặt.

### Câu 8. Idempotency-Key dùng để làm gì? Khách bấm "Đặt hàng" hai lần thì sao? Cùng key nhưng nội dung khác thì sao?

Mục đích: chống tạo trùng đơn khi người dùng bấm hai lần hoặc khi mạng gửi lại request.

- **Cùng key, cùng nội dung:** trả về đơn cũ (HTTP 200).
- **Cùng key, khác nội dung:** trả 409. Hệ thống so sánh bằng hash SHA-256 của nội dung request đã chuẩn hóa thứ tự trường.
- **Hai request trùng nhau chạy song song:** DB có ràng buộc unique trên `idempotency_key`, nên request đến sau gặp lỗi `UniqueConstraintError` và đọc lại đơn đã tạo.

### Câu 9. ⚠️ Thứ tự hiện tại là tạo order → giữ kho → giữ voucher → publish `order.created`. Nếu service sập giữa chừng thì sao? Vì sao hết hàng thì xóa cứng đơn?

Nếu service sập sau khi tạo đơn nhưng trước khi giữ kho, đơn nằm ở `pending_payment` mà chưa giữ kho, và chưa phát `order.created`. Đây là điểm yếu. Hướng xử lý: một job quét các đơn `pending_payment` quá N phút mà chưa có sự kiện, rồi hủy và bù trừ.

Việc xóa cứng đơn (`Order.destroy`) khi hết hàng là có chủ ý: lúc đó chưa giữ gì và chưa phát sự kiện nào, nên đơn không có tác động ra ngoài. Tuy vậy, nhóm đồng ý rằng đổi sang trạng thái `rejected_out_of_stock` sẽ tốt hơn cho việc thống kê tỉ lệ đặt hàng thất bại.

### Câu 10. ⚠️ Order-service publish `order.created` trực tiếp lên Kafka, không qua Outbox. Vì sao không nhất quán với các service khác? Kafka lỗi đúng lúc đó thì sao?

Đây là điểm chưa nhất quán. Hiện tại nếu phát `order.created` thất bại, code bắt lỗi rồi hủy đơn, trả kho và trả voucher, sau đó báo lỗi 502 cho người dùng. Vì vậy không có đơn "ma".

Tuy nhiên, nếu tiến trình chết đúng giữa hai bước thì vẫn có thể lệch dữ liệu. Payment, wallet và gateway dùng Outbox vì chúng xử lý tiền. Bước cải tiến tiếp theo là đưa order-service sang Outbox theo đúng mẫu đó.

---

## 3. Thanh toán

### Câu 11. Giải thích Saga thanh toán bằng ví từng bước. Đây là orchestration hay choreography? Vì sao chọn cách đó?

Các bước:

1. Order-service phát `order.created`.
2. Payment-service ghi Outbox lệnh `wallet.debit.requested`.
3. Wallet-service nhận lệnh qua Inbox, khóa dòng số dư, kiểm tra mã tham chiếu, trừ tiền, ghi sổ cái và Outbox `wallet.debited` trong **cùng một transaction**.
4. Payment-service nhận sự kiện và phát `payment.succeeded`.
5. Order-service chuyển đơn sang `paid` và chốt kho.

Đây là kiểu **orchestration**: payment-service đóng vai trò điều phối, biết các bước tiếp theo. Lý do chọn: luồng tiền cần một nơi nắm toàn bộ trạng thái saga để dễ theo dõi (có `saga_id`, `correlation_id`) và dễ thêm phương thức thanh toán mới.

Riêng phần bù trừ kho và voucher thì order-service tự làm khi nhận sự kiện, nên đó là phối hợp kiểu choreography.

### Câu 12. Vì sao không dùng giao dịch phân tán (2PC)? Eventual consistency ảnh hưởng thế nào tới trải nghiệm người dùng?

Kafka và các DB riêng của từng service không hỗ trợ 2PC chung. Kể cả nếu hỗ trợ, 2PC khóa tài nguyên lâu, và chỉ cần một service sập là treo cả giao dịch.

Saga cho phép mỗi service giữ ACID cục bộ, còn toàn hệ thống đạt nhất quán sau một khoảng thời gian (eventual consistency). Với người dùng, đơn hiển thị "đang xử lý thanh toán" trong vài trăm mili-giây đến vài giây với ví, và đến khi chuyển khoản xong với QR. Giao diện chỉ báo thành công khi đơn đã ở `paid`.

### Câu 13. Outbox và Inbox giải quyết vấn đề gì? Đã có Inbox thì tại sao ví còn cần `reference_id` unique?

- **Outbox** giải quyết trường hợp DB đã commit nhưng gửi Kafka thất bại. Sự kiện được ghi trong cùng transaction với dữ liệu, rồi một worker gửi lại cho đến khi thành công.
- **Inbox** giải quyết trường hợp Kafka gửi trùng message: theo `message_id`, message nào đã xử lý thì bỏ qua.
- **`reference_id`** vẫn cần thêm, vì cùng một nghiệp vụ có thể tới bằng hai message khác `message_id` (ví dụ API retry, hoặc lệnh bị phát lại với id mới). Idempotency ở mức nghiệp vụ, như "đơn 15 chỉ bị trừ tiền một lần", phải nằm ở domain. Inbox chỉ chống trùng ở mức message.

### Câu 14. Làm sao đảm bảo không trừ tiền hai lần? Hai đơn cùng trừ ví một lúc thì sao?

Trong cùng một transaction, wallet-service:

1. Khóa dòng `wallet_balances` (`SELECT … FOR UPDATE`).
2. Kiểm tra `reference_id = order:{id}:debit` đã tồn tại chưa. Nếu có thì trả kết quả cũ.
3. Kiểm tra số dư khả dụng.
4. Trừ tiền và ghi sổ cái.

Hai đơn trừ cùng lúc thì bị xếp hàng nhờ khóa dòng, nên đơn thứ hai thấy số dư đã giảm. DB còn có ràng buộc unique trên `reference_id` làm lớp chặn cuối.

### Câu 15. ⚠️ Ví không đủ tiền thì đơn bị hủy ngay. Vì sao không cho khách đổi phương thức thanh toán hoặc thử lại?

Hiện tại, thiếu tiền thì đơn bị hủy và kho, voucher được trả lại ngay. Nhóm chọn cách này để không giữ kho vô thời hạn và để máy trạng thái đơn giản. Người dùng có thể nạp ví rồi đặt lại.

Hướng cải tiến: thêm trạng thái `awaiting_payment_retry` có thời hạn, ví dụ 15 phút, cho phép chọn lại phương thức. Hết hạn thì mới hủy.

### Câu 16. Với QR SePay: khách chuyển thiếu, thừa, chuyển sau khi QR hết hạn, hoặc chuyển hai lần thì xử lý thế nào?

- **Thiếu:** request chuyển sang `failed`, phát `qr.payment.failed`, đơn bị hủy.
- **Đủ hoặc thừa:** coi là thành công.
- **Hết hạn:** worker đánh dấu `expired` và đơn bị hủy.
- **Trùng:** webhook trùng được chặn vì request đã ở trạng thái `paid`. Ví cũng có mã tham chiếu `order:{id}:external_payment`.

Nhóm cần thừa nhận: tiền thừa và tiền chuyển sau khi hết hạn hiện **chưa tự hoàn về**, và cần đối soát thủ công. Hướng xử lý: ghi nhận vào ví của người dùng dưới dạng `topup`, vì đã biết người dùng nhờ mã yêu cầu thanh toán.

### Câu 17. Webhook SePay được xác thực ra sao? Làm sao chống giả mạo?

Payment-gateway kiểm tra API key trong header theo cơ chế SePay cung cấp (khi đã đặt `SEPAY_WEBHOOK_API_KEY`). Sau đó đối chiếu mã yêu cầu trong nội dung chuyển khoản với request đang chờ, và kiểm tra số tiền. Chỉ khi cả ba khớp mới phát sự kiện thành công. Webhook được log lại để đối soát.

Có thể tăng cường thêm: chỉ nhận request từ IP của SePay, hoặc dùng chữ ký HMAC nếu nhà cung cấp hỗ trợ.

⚠️ Lưu ý: nếu không đặt `SEPAY_WEBHOOK_API_KEY`, code bỏ qua bước kiểm tra key và chỉ ghi cảnh báo vào log. Khi đó ai biết URL cũng có thể gửi webhook giả để được cộng tiền vào ví. Nếu bản deploy đang chạy không có key, hãy trả lời thật: đây là cấu hình tạm cho demo, còn môi trường thật bắt buộc phải đặt key.

### Câu 18. ⚠️ Timeout thanh toán chuyển khoản dùng `setTimeout` trong bộ nhớ. Nếu payment-service khởi động lại hoặc chạy nhiều instance thì sao?

Thừa nhận đây là hạn chế. Timer `setTimeout` mất khi service khởi động lại, và nếu chạy nhiều instance thì các instance không chia sẻ trạng thái với nhau.

Hiện có lớp dự phòng: payment-gateway có worker hết hạn dựa trên `expires_at` lưu trong DB, nên QR vẫn hết hạn đúng. Hạn chế chỉ còn ở trường hợp người dùng chưa từng tạo QR.

Hướng sửa: lưu `payment_deadline` vào DB của payment-service và cho một worker quét định kỳ, giống worker bên gateway và worker đối soát bên wallet.

### Câu 19. Có race condition giữa "QR thanh toán thành công" và "QR hết hạn" không? Cả hai cùng đến thì đơn ở trạng thái nào?

- Ở **gateway**: một request chỉ chuyển một lần từ `pending` sang `paid` hoặc `expired`. Cập nhật có điều kiện trạng thái hiện tại, nên chỉ một sự kiện được phát.
- Ở **order-service**: các hàm xử lý đã chặn trường hợp này. `handlePaymentFailed` và `handlePaymentTimeout` bỏ qua nếu đơn đã `paid` trở đi, còn `handlePaymentSucceeded` bỏ qua nếu đơn đã `cancelled`.

Trường hợp xấu nhất là tiền về sau khi đơn đã hủy. Lúc đó cờ `shouldRefundToWallet` và luồng hoàn tiền về ví xử lý.

### Câu 20. Đơn chuyển khoản bị hủy thì hoàn tiền về ví chứ không về ngân hàng. Có hợp lý không? Cờ `allowWithoutDebit = true` có mở ra lỗ hổng không?

Hoàn về ví vì hoàn ngược ra ngân hàng cần API chi hộ (payout) của ngân hàng hoặc nhà cung cấp, mà SePay bản dùng trong đề tài không có. Sàn thật như Shopee cũng hoàn về ShopeePay theo mặc định. Người dùng có thể dùng số dư cho đơn sau. Rút ra ngân hàng là tính năng mở rộng.

Về cờ `allowWithoutDebit`: nó chỉ áp dụng cho đơn `bank_transfer` đã ở trạng thái `paid`, nghĩa là sàn chắc chắn đã nhận tiền. Mã tham chiếu `order:{id}:refund` là unique, nên mỗi đơn chỉ được hoàn một lần.

---

## 4. Hủy đơn, hoàn tiền, khiếu nại

### Câu 21. ⚠️ Khách được hủy đơn khi đơn đang `shipped`. Hàng đang trên xe thì ai trả phí ship hai chiều? Hoàn kho ngay có đúng không?

Thừa nhận: code hiện chỉ chặn đơn `delivered`.

Quy tắc đúng phải là: buyer chỉ được hủy trước khi seller giao cho vận chuyển (`pending_payment`, `payment_processing`, `paid`, `confirmed`). Khi đã `shipped`, buyer phải từ chối nhận hàng, và đơn đi theo luồng "giao thất bại, hoàn về shop". Kho chỉ được cộng lại khi shop xác nhận đã nhận lại hàng. Phí ship hai chiều do buyer chịu nếu buyer là bên từ chối.

*Cách sửa: thêm `shipped` vào điều kiện chặn trong `cancelOrder` và ẩn nút hủy ở giao diện.*

### Câu 22. ⚠️ Khiếu nại không có thời hạn. Nếu khách khiếu nại sau 15 ngày, khi tiền đã trả cho shop, thì ai chịu?

Thời gian giữ tiền 15 ngày được thiết kế chính là "cửa sổ khiếu nại": trong 15 ngày sau khi giao, tiền vẫn ở sàn, nên hoàn cho buyer không ảnh hưởng tới shop.

Thừa nhận: code chưa chặn khiếu nại sau 15 ngày, và hàm `reverseOrderSettlement` (trừ lại tiền đã trả cho shop) đã có nhưng chưa được gọi. Hướng sửa:

1. Chặn tạo khiếu nại khi `now > settlement_eligible_at`.
2. Mỗi đơn chỉ được có một khiếu nại đang mở.
3. Khi khiếu nại được chấp nhận mà đơn đã đối soát cho shop, gọi `reverseOrderSettlement`.

### Câu 23. Khi khiếu nại được chấp nhận, hệ thống hoàn toàn bộ tiền. Có hỗ trợ hoàn một phần không? Khách có phải gửi trả hàng không?

Phiên bản hiện tại hoàn toàn bộ đơn và chưa theo dõi việc gửi trả hàng. Admin quyết định dựa trên bằng chứng (`evidence_text`).

Muốn mở rộng thì thêm `refund_amount` và danh sách sản phẩm trả vào bảng khiếu nại, cùng trạng thái `return_shipping` và `return_received`. Mã tham chiếu hoàn tiền khi đó đổi thành `order:{id}:refund:{disputeId}`.

### Câu 24. Đơn COD đã giao, khiếu nại được duyệt thì báo "Manual refund is required". Quy trình thủ công đó là gì, ai làm?

Buyer COD trả tiền mặt nên hệ thống không có tài khoản nào để hoàn tự động. Admin xử lý ngoài hệ thống (chuyển khoản cho buyer), hoặc chủ động cộng vào ví.

Hướng tự động hóa là cho phép hoàn COD vào ví buyer, vì sàn đã nhận tiền thu hộ.

### Câu 25. Đơn bị thất lạc khi giao (không bao giờ tới `delivered`) thì xử lý thế nào?

Hiện tại admin có thể buộc hủy (force cancel) đơn chưa giao. Hệ thống bù trừ kho và hoàn tiền vào ví.

Trong thực tế, hãng vận chuyển chịu bồi thường cho shop theo hợp đồng giữa hai bên, nằm ngoài hệ thống. Hướng mở rộng: thêm trạng thái vận chuyển `lost` và `returned` để tự động hủy và hoàn tiền.

---

## 5. Vận chuyển

### Câu 26. ⚠️ Callback từ hãng vận chuyển được xác thực thế nào? Ai cũng gọi được endpoint đó để đánh dấu "đã giao" không?

Thừa nhận: trong bản demo, callback được để công khai để trang giả lập (CarrierSimulator) gọi được. **Đây là lỗ hổng nếu đưa lên môi trường thật.** Endpoint nộp tiền COD cũng đang như vậy.

Cách làm đúng, giống GHN hay GHTK:

- Mỗi hãng có secret riêng.
- Callback phải kèm chữ ký HMAC của nội dung.
- Chỉ nhận từ IP của hãng.
- Kiểm tra trạng thái mới phải đi tiếp được từ trạng thái hiện tại.

*Khuyến nghị: nên sửa trước buổi bảo vệ. Thêm header secret dùng chung là đủ cho demo.*

### Câu 27. Trạng thái giao hàng có được phép đi ngược không? Giao thất bại hoặc hoàn hàng thì sao?

Trạng thái vận chuyển hiện được ghi theo callback và chưa chặn đi ngược. Đơn hàng thì chỉ tiến tới, vì code chỉ chuyển `confirmed → shipped` và sang `delivered`.

Giao thất bại hoặc hoàn hàng chưa được mô hình hóa; đây là phần mở rộng (xem câu 25).

### Câu 28. ⚠️ Đơn không có phí vận chuyển. Phí ship tính thế nào, ai trả?

Phiên bản hiện tại chưa tính phí ship. Đơn chỉ gồm giá hàng trừ giảm giá. Lý do: phí ship phụ thuộc biểu giá của từng hãng (theo khối lượng và khoảng cách), mà hãng vận chuyển trong đề tài là giả lập.

Thiết kế mở rộng: checkout quote gọi API tính phí của hãng; đơn thêm `shipping_fee`; khi đối soát thì trừ phí ship trước khi trả cho shop.

---

## 6. Đối soát tiền cho người bán (settlement)

### Câu 29. Vì sao giữ tiền 15 ngày sau khi giao mới trả cho shop? Con số 15 dựa trên căn cứ gì?

Số ngày lấy theo thực tế: các sàn giữ tiền đến khi hết thời hạn trả hàng. Shopee khoảng 7 ngày sau khi giao, cộng thời gian xử lý.

Giá trị được cấu hình qua biến môi trường `SETTLEMENT_DELAY_DAYS`, không cố định trong code. Mục đích là bảo vệ buyer: nếu có khiếu nại thì tiền vẫn ở sàn.

### Câu 30. Với COD, tiền nằm ở shipper. Trạng thái `awaiting_cod_remittance` được giải quyết khi nào, ai xác nhận?

Khi đơn COD giao xong, hệ thống tạo khoản đối soát ở trạng thái `awaiting_remittance`. Hãng vận chuyển gọi API nộp tiền COD; wallet-service kiểm tra số tiền khớp và mã tham chiếu chưa dùng, rồi chuyển khoản đối soát sang `pending`. Sau 15 ngày, tiền được trả cho shop như các đơn khác.

(Lưu ý: endpoint này hiện công khai, xem câu 26.)

### Câu 31. ⚠️ Ai chịu chi phí voucher?

Thừa nhận: shop hiện nhận `total_price`, tức giá **sau** giảm.

- Với voucher của shop thì đúng, vì shop tự giảm giá.
- Với voucher của sàn (`shop_id = null`) thì sai, vì shop đang gánh tiền khuyến mãi của sàn.

Cách sửa: tính tiền trả shop bằng `subtotal − giảm giá của voucher shop`; khoản giảm của voucher sàn do sàn chịu và ghi bút toán `platform_promotion_expense`. Đơn đã lưu `voucher_snapshot`, nên có đủ dữ liệu để phân biệt.

### Câu 32. Người bán rút tiền (payout) theo quy trình nào? Có cần admin duyệt không?

Shop gửi yêu cầu rút tiền từ số dư đã đối soát. Admin duyệt rồi chuyển khoản thủ công, sau đó bấm hoàn tất hoặc thất bại; các endpoint `/payouts/:referenceId/complete` và `/fail` chỉ admin gọi được. Nếu thất bại thì tiền quay lại số dư của shop. Mọi bước đều ghi vào sổ cái.

---

## 7. Voucher

### Câu 33. Voucher của shop và voucher của sàn khác nhau thế nào? Có được dùng nhiều voucher cùng lúc không?

- Voucher có `shop_id` chỉ áp dụng cho đơn của shop đó.
- Voucher `shop_id = null` là voucher sàn.

Mỗi voucher có số lượng, giá trị đơn tối thiểu, mức giảm tối đa, giới hạn số lần dùng mỗi người và thời hạn.

Hiện tại mỗi đơn dùng một voucher. Muốn cho phép dùng chồng voucher shop và voucher sàn thì cần quy tắc thứ tự áp dụng, nên nhóm để ở phần mở rộng.

### Câu 34. Voucher được giữ lúc đặt và chốt lúc thanh toán. Hai người cùng lúc dùng voucher chỉ còn 1 lượt thì sao?

Hàm giữ voucher chạy trong transaction và khóa dòng voucher (`LOCK.UPDATE`), rồi kiểm tra `used_count < quantity` và tăng `used_count`. Người thứ hai phải chờ khóa, sau đó thấy voucher đã hết lượt và nhận lỗi 409.

Mã đơn hàng cũng được dùng để chống giữ voucher hai lần cho cùng một đơn.

### Câu 35. Đơn bị hủy thì lượt dùng voucher có được trả lại không? Có bị lạm dụng bằng cách đặt rồi hủy liên tục không?

Có trả lại, vì việc đếm lượt dùng chỉ tính các bản giữ ở trạng thái `reserved` hoặc `committed`. Đây là hành vi đúng: đơn bị hủy thì voucher chưa thực sự được dùng.

Lạm dụng bằng cách đặt rồi hủy không đem lại lợi ích, vì người dùng chỉ lấy lại đúng lượt của mình. Rủi ro thật là giữ chỗ voucher của người khác trong lúc săn sale. Cách chống: giới hạn số đơn `pending` của mỗi người và tự hủy đơn chưa thanh toán sau một khoảng thời gian.

---

## 8. Tồn kho

### Câu 36. Phân biệt `stock_on_hand`, `reserved_stock` và hàng có thể bán. Câu SQL chống bán vượt tồn kho như thế nào?

Ba đại lượng:

- `stock_on_hand`: hàng thực có.
- `reserved_stock`: hàng đang giữ cho đơn chưa chốt.
- Hàng có thể bán = `stock_on_hand − reserved_stock`.

Câu lệnh

```sql
UPDATE inventory
SET reserved_stock = reserved_stock + :quantity
WHERE ... AND stock_on_hand - reserved_stock >= :quantity
```

vừa kiểm tra vừa cập nhật trong **một câu lệnh duy nhất**, nên hai request đồng thời không thể cùng vượt qua bước kiểm tra. Nếu không cập nhật được dòng nào thì hết hàng, toàn bộ transaction rollback, và trả lỗi 409.

### Câu 37. ⚠️ Hàng giữ chỗ không có thời hạn. Đơn COD mà shop không bao giờ xác nhận thì sao?

Thừa nhận. Với ví và QR thì không sao, vì saga luôn kết thúc bằng thành công, thất bại hoặc hết hạn, và kho được trả lại. Với COD mà seller không xác nhận, hàng bị giữ mãi.

Hướng sửa: thêm `expires_at` cho bản giữ kho, hoặc tự hủy đơn COD chưa được xác nhận sau 48 giờ, giống quy định của sàn thật.

### Câu 38. Sản phẩm có biến thể (size, màu): tồn kho tính theo biến thể hay theo sản phẩm?

Tồn kho được tính theo cặp `(product_id, variant_id)`, có index unique. Sản phẩm không có biến thể dùng `variant_id = ''`.

---

## 9. Đánh giá, shop, admin

### Câu 39. ⚠️ Điều kiện để được đánh giá sản phẩm là gì? Khách có đánh giá được khi chưa nhận hàng không? Đánh giá được nhiều lần không?

Mỗi người chỉ đánh giá một lần cho mỗi sản phẩm (index unique `productId + userId`).

Thừa nhận: điều kiện "đã mua" hiện chỉ loại đơn `cancelled`. Nghĩa là khách đánh giá được khi chưa nhận hàng, khi thanh toán thất bại, hoặc khi đơn đã hoàn tiền. Đúng ra phải yêu cầu đơn ở trạng thái `delivered`, hoặc `refunded` nếu muốn cho phép đánh giá tiêu cực.

*Cách sửa: trong `hasPurchasedProduct`, thay điều kiện `status !== 'cancelled'` bằng `status === 'delivered'`.*

### Câu 40. ⚠️ Admin đổi trạng thái đơn có bị ràng buộc không?

Thừa nhận: bảng chuyển trạng thái hợp lệ mới áp dụng cho đơn COD. Với đơn ví hoặc chuyển khoản, admin có thể nhảy thẳng từ `pending_payment` sang `delivered` mà chưa có tiền. Đúng ra admin không được phép chuyển sang `paid` hoặc các trạng thái sau đó nếu không có sự kiện thanh toán.

Cách sửa: dùng chung một máy trạng thái cho mọi phương thức thanh toán. Trong vận hành thật, quyền sửa trạng thái thủ công của admin cũng cần được ghi nhật ký kiểm toán (audit log).

### Câu 41. Quy trình duyệt và ẩn sản phẩm diễn ra thế nào? Sản phẩm bị ẩn khi đang có trong giỏ hoặc trong đơn đang xử lý thì sao?

Sản phẩm phải ở trạng thái `moderationStatus = approved` mới bán được. Khi tạo đơn, order-service kiểm tra lại trạng thái này. Vì vậy sản phẩm bị ẩn khi đang nằm trong giỏ thì không đặt được nữa (lỗi 409 "A product is unavailable").

Đơn đã tạo trước đó vẫn tiếp tục, vì giá và thông tin sản phẩm đã được lưu cố định trong đơn.

### Câu 42. Chat và live stream với AI co-host phục vụ quy trình nghiệp vụ nào?

- Chat giữa buyer và seller phục vụ tư vấn trước khi mua và hỗ trợ sau khi mua.
- Live stream (LiveKit) cùng AI co-host phục vụ bán hàng qua video trực tiếp (live commerce). AI hỗ trợ trả lời câu hỏi của người xem về sản phẩm trong lúc seller đang phát.

Cả hai đều dẫn về cùng luồng giỏ hàng và đặt hàng.

---

## 10. Kiến trúc

### Câu 43. Tại sao chia thành nhiều service như vậy? Ranh giới dựa trên tiêu chí gì? Với quy mô đồ án thì có phải thiết kế quá mức không?

Ranh giới giữa các service bám theo các bounded context nghiệp vụ, mỗi context có dữ liệu và quy tắc riêng: đơn hàng, tiền trong ví, cổng thanh toán, tồn kho, voucher.

Với quy mô đồ án thì đúng là phức tạp hơn mức cần. Nhưng mục tiêu của đề tài là **nghiên cứu bài toán nhất quán dữ liệu khi tiền và hàng nằm ở các service khác nhau**, và bài toán này chỉ xuất hiện khi đã tách service. Nhóm cũng không tách vụn: mỗi service sở hữu một nhóm bảng có quy tắc nghiệp vụ riêng.

### Câu 44. Mỗi service có DB riêng. Màn hình thống kê của admin cần dữ liệu từ nhiều service thì lấy bằng cách nào?

Dùng API composition: gateway hoặc frontend gọi API thống kê của từng service rồi ghép lại, ví dụ thống kê doanh thu shop nằm ở order-service.

Khi dữ liệu lớn, hướng đúng là xây một read model hoặc kho dữ liệu riêng, được cập nhật từ các sự kiện Kafka (CQRS).

### Câu 45. API Gateway truyền `x-user-role` và `x-user-id` vào header. Nếu gọi thẳng vào service thì có giả mạo được không?

Gateway xóa các header `x-user-id`, `x-user-role` và `x-user-shop-id` do client gửi lên, rồi tự gắn lại từ JWT đã xác thực (`api-gateway/server.js`). Các service nội bộ được thiết kế để chỉ nằm trong mạng nội bộ Docker, không lộ ra ngoài.

Hạn chế: nếu ai đó vào được mạng nội bộ thì có thể giả mạo. Hướng cải tiến là mTLS hoặc token riêng giữa các service.

### Câu 46. Nhóm kiểm thử thế nào? Có test kịch bản lỗi (Kafka sập, message trùng, timeout) không?

- Test chức năng thủ công theo `TESTCASES.md`.
- Script E2E `test_e2e_api.py`.
- Test E2E trên giao diện bằng Playwright (`frontend/tests/`).
- Unit test của gateway (`api-gateway/tests/`).
- Bộ pytest cho chatbot (`chatbot-service/tests/`).

Kịch bản lỗi thanh toán được giả lập bằng các biến môi trường `BANK_TRANSFER_SHOULD_FAIL` và `BANK_TRANSFER_SHOULD_TIMEOUT`.

Thừa nhận: chưa có test tự động cho trường hợp Kafka sập hoặc message bị gửi trùng. Hướng làm: chaos test, ví dụ dừng container Kafka giữa chừng rồi kiểm tra Outbox gửi bù.

---

## 11. Chatbot

### Câu 47. Chatbot có được tự đặt đơn hoặc hủy đơn thay người dùng không? Làm sao chống chatbot bịa sản phẩm hoặc giá? Đánh giá chatbot bằng gì?

Chatbot không tự thực hiện thao tác thay đổi dữ liệu. Mọi thao tác như sửa giỏ hàng hay checkout đều tạo ra một `pending_action`, và chỉ thực hiện khi người dùng xác nhận (`confirm_cart_mutation`, `confirm_checkout`). Thao tác cũng đi qua đúng API có phân quyền như người dùng.

Chống bịa: sản phẩm và giá chỉ được lấy từ catalog thật qua bước tìm kiếm, và câu trả lời chỉ gợi ý những sản phẩm có trong catalog.

Đánh giá bằng bộ 30 câu hỏi kèm khảo sát người dùng trong `docs/evaluation/`.

---

## 12. Vì sao nhóm không làm quản lý kho (WMS), tích hợp ERP và actor vận chuyển

Nguyên tắc chung khi trả lời: **đừng nói "không kịp thời gian"**. Hãy nói rằng nhóm đã **xác định ranh giới hệ thống** (system boundary), và chỉ ra rằng kiến trúc đã chừa sẵn chỗ để tích hợp.

### Câu 48. Vì sao nhóm không làm quản lý kho (WMS)?

Hệ thống là **sàn nhiều người bán**: sàn không sở hữu hàng và không vận hành kho. Kho vật lý thuộc về từng seller. Việc nhập kho, xuất kho, kiểm kê, quản lý vị trí kệ và lô hạn sử dụng là nghiệp vụ nội bộ của seller, thường được làm bằng phần mềm riêng của họ như KiotViet, Sapo hay MISA.

Thứ sàn cần quản lý là **số lượng có thể bán**, và nhóm đã làm phần này trong inventory-service: tồn thực tế, tồn đang giữ, tồn có thể bán, giữ kho, chốt kho, trả kho theo saga, và chống bán vượt tồn kho khi nhiều người đặt cùng lúc. Với một sàn, đây mới là phần khó và quan trọng.

Chỉ khi sàn cung cấp dịch vụ kho hộ người bán (fulfillment, như Shopee hay Lazada) thì mới cần WMS. Đó là một mô hình kinh doanh khác, nằm ngoài phạm vi đề tài.

**Câu hỏi nối tiếp dễ gặp: "Nếu một shop có nhiều kho thì sao?"**

Thêm `warehouse_id` vào khóa của bảng tồn kho, và khi giữ kho thì chọn kho theo địa chỉ giao hàng. Luồng saga không phải đổi.

### Câu 49. Vì sao nhóm không tích hợp ERP?

ERP là hệ thống **của doanh nghiệp bán hàng**, không phải của sàn. Mỗi seller có thể dùng một ERP khác nhau (SAP, Odoo, MISA, Bravo), mỗi ERP có API và mô hình dữ liệu riêng. Tích hợp thật cần môi trường ERP thật để kiểm thử, mà nhóm không có. Đây cũng là bài toán tích hợp giữa doanh nghiệp với nhau, lệch khỏi trọng tâm của đề tài.

Tuy vậy, kiến trúc hướng sự kiện đã sẵn sàng cho việc tích hợp:

- Các sự kiện `order.paid`, `order.delivered`, `payment.refunded` và `shop.settlement.completed` đã có trên Kafka.
- Để tích hợp ERP, chỉ cần viết thêm một **adapter service** đóng vai trò lớp chống nhiễm (anti-corruption layer): nhận sự kiện rồi chuyển đổi sang định dạng của ERP.
- Chiều ngược lại, ERP đẩy tồn kho vào qua API cập nhật tồn kho.
- Toàn bộ việc này không phải sửa các service hiện có.

Ngoài ra, đơn hàng đã có trường yêu cầu xuất hóa đơn (`invoice_request`) để kết nối với hóa đơn điện tử.

### Câu 50. Vì sao không có actor vận chuyển (shipper)?

Trong use case, hãng vận chuyển là **tác nhân hệ thống bên ngoài** (external system actor), không phải người dùng đăng nhập vào hệ thống. Shipper dùng app của hãng (GHN, GHTK), không dùng app của sàn. Vì vậy nhóm không làm giao diện cho shipper. Đây là cách các sàn thật vận hành.

Tích hợp hãng thật cần hợp đồng doanh nghiệp, API key và tài khoản thử nghiệm của hãng. Nhóm đã **thiết kế đầy đủ phía sàn**:

- Thực thể `Shipment` có mã vận đơn và các mốc trạng thái (`requested → handed_over → picked_up/in_transit → delivered`).
- Endpoint nhận callback.
- Luồng đối soát tiền COD.
- Trang giả lập hãng vận chuyển (CarrierSimulator) để demo.

Khi tích hợp GHN thật, chỉ cần thêm một adapter: gọi API tạo vận đơn, và chuyển đổi mã trạng thái của GHN sang trạng thái nội bộ.

**Lưu ý:** khi nói "callback từ hãng", giáo viên rất có thể hỏi tiếp câu 26 về xác thực. Nên sửa lỗ hổng callback công khai trước buổi bảo vệ.

---

## Mẹo khi trả lời

- Câu 2, 11 và 14 gần như chắc chắn bị hỏi. Chuẩn bị sẵn sơ đồ sequence thanh toán (`docs/diagrams/sequence/4-3-7-thanh-toan-don-hang.html`) để chiếu ngay. Hiện chưa có sơ đồ trạng thái (state machine) của đơn hàng; nên vẽ thêm một sơ đồ.
- Với câu ⚠️: nêu giới hạn, nêu rủi ro, nêu hướng sửa. Nếu đã sửa trước buổi bảo vệ thì nói rõ "nhóm đã phát hiện và khắc phục".
- Khi bị hỏi "sao không làm X", trả lời bằng ranh giới hệ thống và điểm mở rộng đã thiết kế sẵn, không trả lời bằng thời gian.
