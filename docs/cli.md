# TubaTek CLI · Sprint 9

> Historical sprint record. See [v1.0.0](stable.md) for current distribution, acceptance and licensing.

Dùng Node.js 22 trở lên và npm. Bản preview nằm trong repo private. CLI chạy qua npm script và chưa phát hành lên npm. Từ thư mục gốc của repo, chạy cùng chuỗi lệnh này trong PowerShell hoặc Bash.

~~~sh
npm ci --ignore-scripts
npm run build
npm run tubatek -- create ../my-workspace
cd ../my-workspace
npm ci --ignore-scripts
npm run tubatek -- add contacts --template vue
npm run tubatek -- add projects --template vanilla
npm run dev
~~~

Mở http://127.0.0.1:4180/contacts rồi chuyển sang /projects. Mỗi app có bộ đếm riêng. Sửa apps/contacts/index.ts hoặc apps/projects/index.ts và tải lại trang để biên dịch lại. Dev bỏ qua bước kiểm tra kiểu. Dừng bằng Ctrl+C trước khi chạy bản build trên cùng cổng.

~~~sh
npm run build -- --version 1.0.0
npm run check -- --version 1.0.0
npm run serve -- --version 1.0.0 --port 4180
~~~

## Quy ước

- create yêu cầu thư mục trống hoặc chưa tồn tại trong thư mục cha có sẵn. Workspace chứa shell, CLI, templates, runtime và adapter đã biên dịch trong vendor, cùng lockfile. Có thể di chuyển workspace riêng và chạy lại npm ci. Giữ bản sao này trong phạm vi private. Cập nhật runtime trong repo gốc không tự cập nhật vendor.
- add tạo apps/<id>/app.json và index.ts. ID bắt đầu bằng chữ thường ASCII, tối đa 63 ký tự gồm chữ thường, số và dấu gạch ngang. CLI chặn tên thiết bị Windows, apps và ID đã tồn tại. Mỗi app xuất activate. Vue dùng chung một runtime qua import map, Vanilla dùng DOM API. Danh sách app sắp xếp theo ID.
- build chạy TypeScript strict rồi đóng gói ESM và ghi releases/X.Y.Z qua thư mục tạm. Phiên bản mặc định là 1.0.0. Chọn phiên bản mới sau khi sửa mã. CLI từ chối ghi đè bản cũ.
- check trả mã lỗi khi manifest sai cấu trúc, phiên bản sai, tệp thiếu, thừa hoặc hash không khớp. serve kiểm tra trước khi phục vụ snapshot trong bộ nhớ. Chọn phiên bản cũ bằng --version để chạy lại. dev và serve chỉ bind loopback, có thể chọn --port 0 để hệ điều hành cấp cổng.
- Shell kiểm tra SHA-256 của app trước khi import. Phải tin cậy manifest và nguồn cung cấp shell. Người có quyền sửa đồng thời manifest và bundle có thể thay cả hai. Chỉ chạy mã tin cậy cùng origin. Chữ ký và CDN thuộc Sprint 12. Manifest này dành cho workspace cục bộ, tách khỏi quy trình phát hành từng app của Lab.

## Kiểm thử

Sau khi build repo và cài trình duyệt Playwright, chạy npx playwright test tests/cli.spec.mjs --browser all. Mỗi engine tạo workspace trong đường dẫn có khoảng trắng, cài từ lockfile, chạy dev và serve, chuyển app, kiểm tra deep link và thử các trường hợp lỗi. npm run test:all bao gồm bài này. Có thể đặt TUBATEK_TEST_PORT khi cổng 4173 đang bận.

## Nghiệm thu Sprint 9

Node 24.11.1 trên Windows 11 Enterprise x64 và Ubuntu 24.04.3 x64 trong WSL2. Trên Ubuntu, các thư viện trình duyệt bổ sung được nạp từ thư mục kiểm thử tạm. Playwright bỏ qua bước dò thư viện hệ thống và chạy cả ba engine thực tế.

Sau npm run build, chạy npm run test:templates để tạo hai workspace độc lập và build app orders phiên bản 2.0.1. Bài kiểm thử cũng xác nhận vue.js chỉ xuất hiện trong release Vue. Hash SHA-256 của manifest trùng nhau trên hai hệ điều hành trong lần thử này.

| Template | SHA-256 của manifest.json |
| --- | --- |
| Vanilla | 13a129f30fcc00f64b4c3857b1092ba959d28b6b7ff4894774ff9a63d28c75e6 |
| Vue | c0bb512a00a4a8cd874019b20797037728d0595769c6391b10211e967c6e7f46 |

Bộ hồi quy Sprint 9 đạt 153/153 trên mỗi hệ điều hành, gồm 51 bài cho từng engine Chromium, Firefox và WebKit. Windows chạy npm run verify. Ubuntu chạy npm run test:all, npm run preview và npm audit. Gitleaks chạy trên Windows.
