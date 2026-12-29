# Roadmap · TubaTek MFE 1.0

Một sprint kéo dài một tháng. Sprint 5–16 là 12 tháng kế hoạch, gồm Sprint 5. Không suy ra ngày phát hành từ số sprint. Ưu tiên MFE đến khi đạt chuẩn v1.0. Dùng Lab để kiểm chứng các tích hợp. Chưa chuyển hệ thống ERP đang chạy hoặc cấp tài nguyên cloud.

[Blueprint](blueprint.md) · [Backlog CSV](backlog.csv) · [Hướng dẫn trải nghiệm](quickstart.md)

| Sprint | Kết quả bàn giao | Điều kiện nghiệm thu chính |
| --- | --- | --- |
| 1 | Runtime và lifecycle | Một root, dọn tác vụ cũ, deep link và retry |
| 2 | Vue, event bus, Lab | Hai app, ba trình duyệt, 100 lượt chuyển ổn định |
| 3 | Phát hành từng app | Nâng và phục hồi Contacts, hash Shell và Projects giữ nguyên |
| 4 | Developer Preview nội bộ | SBOM, gói độc lập, kiểm tra bí mật. Còn hai lượt thử bên ngoài và duyệt quyền |
| 5 | Advanced Routing | Route lồng, tham số, guard, redirect và lịch sử qua ba trình duyệt |
| 6 | Chia sẻ dependency | Lập đồ thị phiên bản, kiểm tra singleton, cô lập xung đột trước khi chạy |
| 7 | Cô lập CSS và tài nguyên | Kiểm tra style, focus, overlay, timer, observer khi tháo app |
| 8 | Giao tiếp và state | Command có timeout, store theo phiên, kiểm tra hợp đồng và thu hồi |
| 9 | [CLI và templates](cli.md) | Tạo, chạy, build và kiểm thử dự án mẫu sạch bằng một quy trình |
| 10 | [Nhiều app đồng thời](composition.md) | Layout, slot, widget, lỗi cục bộ và điều hướng bằng bàn phím |
| 11 | [Phân quyền và sandbox](permissions.md) | Thu hồi capability, bridge iframe, kiểm thử từ chối mặc định |
| 12 | [Phát hành từ xa](remote.md) | Đã diễn tập chữ ký, canary và rollback cục bộ. TT-12B chờ CDN thật được duyệt. |
| 13 | [DevTools và hiệu năng](diagnostics.md) | Trace đã lọc dữ liệu, ngân sách tải, bộ nhớ và so sánh hồi quy |
| 14 | [Bộ adapter](adapters.md) | React, Web Components, Angular, Vue và vanilla cùng qua một bộ hợp đồng |
| 15 | [SDK, portal và tích hợp](testing.md) | Mẫu tích hợp host, migration, ma trận tương thích và hai lượt quickstart độc lập đang chờ phản hồi |
| 16 | [RC và 1.0](release-candidate.md) | Khóa API, kiểm toán, diễn tập phục hồi, quyết định phát hành nội bộ |

## Nhịp làm việc

- Tuần 1 xác nhận đầu ra, thiết kế hợp đồng và viết ca lỗi trước.
- Tuần 2 triển khai runtime cùng ví dụ dùng được trong Lab.
- Tuần 3 kiểm thử sạch, chạy hồi quy, kiểm tra bảo mật và đo hiệu năng.
- Tuần 4 demo cho founder, ghi bằng chứng và quyết định nhận, sửa hoặc dời. Hạng mục dời vẫn mở.
- Founder quyết định phạm vi và nghiệm thu. AI hỗ trợ triển khai và tái hiện phép thử. Người thử độc lập tự ghi phản hồi. Không tự ký thay hoặc giả lập phản hồi người dùng.

## Các mốc bắt buộc

**S8** hoàn thiện hợp đồng lõi. **S12** kiểm chứng tích hợp và phục hồi. **S15** hoàn thiện trải nghiệm developer. **S16** chỉ gắn v1.0 khi mọi yêu cầu bắt buộc trong backlog đã có bằng chứng, không còn lỗi nghiêm trọng, kiểm thử sạch trên ba engine, kiểm tra bảo mật và phục hồi đạt, tài liệu nâng cấp đã thử và founder chấp thuận. Nếu chưa có môi trường CDN thật được duyệt thì ghi rõ còn thiếu nghiệm thu từ xa.

Dùng npm run readiness để đếm các mục Done và liệt kê các mục P0 còn mở. Trạng thái Done là có bằng chứng kỹ thuật, Review là chờ người xác nhận, Planned là chưa triển khai. Không dùng tỷ lệ phần trăm ước đoán. Theo dõi từng ID trong CSV. Mã MFE-01 đến MFE-09 kế thừa các sprint trước. Các ID TT-xx nằm riêng trong repo framework để không trùng mã tích hợp ERP. Mục tiêu là mở mã nguồn toàn bộ TubaTek MFE, gồm runtime, adapter, CLI, template, Lab, mã ví dụ, công cụ phát hành, kiểm thử và tài liệu. Trong giai đoạn phát triển, kho mã vẫn private. Founder duyệt giấy phép, thời điểm mở repo và phát hành package riêng.
