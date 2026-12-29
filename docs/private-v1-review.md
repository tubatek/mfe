# TubaTek MFE · Hồ sơ duyệt v1.0 nội bộ

**HOLD** · Ứng viên 1.0.0-rc.1 tại 03f0475. Chưa gắn tag chính thức. Giữ kho private và UNLICENSED. Duyệt nội bộ không cấp quyền mở kho, xuất bản registry hoặc phân phối ra ngoài.

## MFE-09 · Quyền sử dụng và nguồn gốc

| Đã kiểm tra | Kết quả | Còn cần xác nhận |
| --- | --- | --- |
| Lịch sử đến 03f0475 | 16 commit có nhãn tác giả TubaTek. Không có chữ ký Git hoặc dòng Signed-off-by. | Founder xác nhận quyền sử dụng nội bộ đối với các đóng góp, mã có hỗ trợ AI, tên, hình ảnh và ràng buộc hợp đồng. Không ký lùi ngày. |
| [Danh sách giấy phép](licenses.csv) và [SBOM](sbom.cdx.json) | 68 thành phần khóa phiên bản. 57 MIT, 5 Apache-2.0, 2 MPL-2.0 và 4 giấy phép khác. | Rà soát nghĩa vụ tương ứng với phạm vi sử dụng. Kiểm tra lại trước khi thay đổi phạm vi phân phối. |
| [Gói runtime](rc-evidence.json) | 23 tệp, không có dependency npm khi chạy. Không gồm Lab, CLI, adapter hoặc bộ thử CDN. | Duyệt riêng phạm vi phát hành toàn bộ repo sau này. |
| Lab và công cụ | Đã tìm thấy tệp giấy phép cài đặt của Vue, React, React DOM, scheduler, Angular core, RxJS và hai gói axe. React đóng gói trong Lab, Vue được nạp riêng. | Lưu thông báo cần thiết theo từng gói. Rà soát các tệp nhúng và phụ thuộc bắc cầu trước khi phân phối. |

Chưa có xác nhận của chủ sở hữu. Xem [quy trình đóng góp](../CONTRIBUTING.md) và [phạm vi rà soát](review.md). Hoàn tất thêm hai lượt thử trước khi đóng MFE-09.

## TT-15D · Hai lượt thử độc lập

Dùng [hướng dẫn song ngữ và bảng A/B](quickstart.md). Mỗi người bắt đầu trên một bản cài sạch, tự thực hiện trong 15 phút. Ghi mã commit, OS, Node/npm, thời gian, kết quả lọc Linh, hoàn thành tác vụ, quay lại, Retry, vướng mắc và xác nhận không có trợ giúp. Không ghi tên, email, thông tin đăng nhập hoặc dữ liệu thật. Nếu lỗi, ghi cách sửa và kết quả thử lại. Hai lần chạy tự động không tính vào A/B. Không cấp quyền truy cập repo khi chưa được duyệt.

## TT-12B · CDN miễn phí

### Vì sao cân nhắc thêm dịch vụ lưu trữ tĩnh

Registry quản lý phiên bản package. CDN phân phối tệp qua HTTPS. TubaTek cần tệp module bất biến và một con trỏ ký số cập nhật được ở cùng URL. Đã đo bằng HEAD chỉ đọc trên metadata Vue công khai. Các kết quả sau phản ánh điểm truy cập lúc thử, chưa nghiệm thu nội dung riêng của TubaTek.

| Dịch vụ | URL cố định | URL chọn phiên bản | Đánh giá |
| --- | --- | --- | --- |
| [jsDelivr](https://www.jsdelivr.com/) | [Vue 3.5.48](https://cdn.jsdelivr.net/npm/vue@3.5.48/package.json) trả 200, immutable một năm và 304 với ETag trùng | [Vue 3](https://cdn.jsdelivr.net/npm/vue@3/package.json) trả 200, max-age 604800 và s-maxage 43200 | Hợp với module công khai cố định. Alias không đáp ứng yêu cầu tái xác thực mỗi lần mount. |
| [UNPKG](https://unpkg.com/) | [Vue 3.5.48](https://unpkg.com/vue@3.5.48/package.json) trả 200, max-age 31536000, không thấy ETag trong HEAD | [Vue 3](https://unpkg.com/vue@3/package.json) trả 302 | Hợp với package npm công khai ghim phiên bản. Loader từ chối redirect. |
| [GitHub Packages](https://docs.github.com/en/packages/learn-github-packages/introduction-to-github-packages) | Registry private yêu cầu xác thực và có hạn mức | Chỉ diễn tập đóng gói cục bộ | Không đưa token registry vào trình duyệt. |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/) | Có thể cấu hình _headers riêng theo đường dẫn | Có thể giữ URL signed.json cố định qua các lần triển khai | Phương án chờ duyệt. Phải đo lại trên môi trường thật. |

Đề xuất một dự án [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) riêng trên tài khoản Free với tên miền pages.dev mặc định. Chỉ dùng [tài sản tĩnh](https://developers.cloudflare.com/pages/functions/pricing/). Không kết nối GitHub, dùng Functions, cấu hình DNS, mua gói hay sử dụng Azure Front Door. Dừng nếu cần nâng cấp hoặc thanh toán. Chỉ được tải tệp thử công khai sau khi được duyệt. Tên dự án, URL, tệp thử và metadata ký số có thể được truy cập công khai.

### Chuẩn bị và kiểm tra ngoại tuyến

~~~sh
npm ci --ignore-scripts
npm run build
npx playwright install chromium
node --test scripts/pages-drill.test.mjs
~~~

Bộ thử tạo hai module giả lập chỉ hiện chuỗi Cache probe, khóa tạm trong bộ nhớ và ba snapshot. Chỉ khóa công khai được lưu ở thư mục cha. Từng snapshot chứa hai module theo hash, signed.json và _headers. Không dùng source app, runtime, dữ liệu khách hàng hay secret thật. Mô phỏng từ chối byte bị sửa và con trỏ sai phiên bản. Thiết lập này kiểm tra đường đọc tĩnh. Quy trình ghi có điều kiện và xung đột ghi vẫn được kiểm tra riêng theo [remote](remote.md).

### Chỉ chạy sau khi duyệt công khai

1. Xác nhận tài khoản và dự án Pages Free dành riêng cho thử nghiệm. Dùng đúng origin HTTPS do Pages cấp. Tạo bộ mới cho từng lượt, hiệu lực tối đa 24 giờ.
2. Chạy lệnh create bên dưới và giữ nguyên thư mục vừa tạo. Mỗi lần chỉ tải **nội dung của một thư mục con** 1, 2 hoặc 3 lên cùng origin chính. Không tải thư mục cha hoặc toàn bộ dist.
3. Sau mỗi lần tải, chạy probe tương ứng và giữ kết quả cục bộ. Nếu edge chưa ấm, đợi và kiểm tra lại cùng bước. Không chuyển bước khi kết quả chưa đạt.
4. Kiểm tra lần lượt 1.0.0 → 2.0.0 → 1.0.0 với revision tăng từ 1 lên 3. Chỉ chấp nhận tài sản có hash đúng, immutable một năm, CORS, Cloudflare HIT và pointer no-cache. ETag hiện tại phải cho 304, ETag trước đó phải trả 200 với nội dung mới. Phiên bản khôi phục phải có hash gốc.
5. Probe tự chạy Lab trong Chromium, chuyển qua màn hình quyền rồi quay lại để xác nhận sử dụng cache trình duyệt. Đối chiếu hành vi phát lại với bài thử cục bộ. Lưu kết quả đã loại bỏ thông tin tài khoản, thời gian truyền, mã phản hồi và hash. Duyệt dọn dự án thử sau nghiệm thu. Không cam kết thu hồi bản sao công khai trong cache.

~~~sh
node scripts/pages-drill.mjs create https://PROJECT.pages.dev
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 1
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 2
node scripts/pages-drill.mjs probe dist/drill-XXXXXX 3
~~~

Thay PROJECT bằng tên thực viết thường và XXXXXX bằng phần hậu tố do create trả về. Mỗi lệnh probe chỉ chạy sau lần tải snapshot tương ứng. [Tài liệu cache Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/) mô tả ETag và revalidation. Phải đo thực tế trên origin được phê duyệt.

## TT-16C · Quyết định cuối

GitHub Issues không có issue mở tại lần kiểm tra ứng viên. Đây là một nguồn thông tin để rà soát lỗi. Cần kiểm tra cả phản hồi A/B và kết quả CDN. Xem [báo cáo RC](release-candidate.md) về dao động hiệu năng. Chạy lại kiểm thử, quét secret, kiểm kê dependency, so sánh gói và diễn tập rollback trên commit phát hành cuối cùng. Bản stable đổi version phải có digest mới.

| Trường | Trạng thái |
| --- | --- |
| Kết quả A/B và xác nhận quyền | Chờ |
| CDN thật | Chờ |
| Commit stable, hash và báo cáo cuối | Chưa tạo |
| Người duyệt, ngày, bằng chứng ký | Chưa có |
| Quyết định của founder | Chưa ghi nhận |

Sau khi các mục trên có bằng chứng, founder quyết định GO hoặc HOLD cho một commit cụ thể. Chỉ GO cho phép tạo tag stable nội bộ. Không tự động phát hành hoặc chuyển trạng thái dựa vào kết quả CI.
