# Developer Preview · 15-minute trial

## English

Use a private GitHub account with read access, Git, Node.js 22+ and npm 11. Tested on Windows and Ubuntu with Node 24 and npm 11.18. Start the timer before cloning. No cloud account, keys or database required.

```sh
git clone https://github.com/tubatek/mfe.git
cd mfe
npm ci --ignore-scripts
npm start
```

Open [Contacts](http://127.0.0.1:4173/contacts). Expect Verified release 1.0.0 on a fresh checkout. Filter by Linh, switch to Projects, complete one task and return. Confirm the filter survived. Simulate a load failure and retry. Expect Projects to recover with one completed task. Stop the server with Ctrl+C. Record the time and any blocked step. Use only the built-in fixtures.

## Tiếng Việt

Cần tài khoản GitHub được cấp quyền đọc repo, Git, Node.js 22 trở lên và npm 11. Bắt đầu tính giờ trước khi clone. Chạy bốn lệnh phía trên. Không cần tài khoản cloud hay cơ sở dữ liệu.

Mở [Danh bạ](http://127.0.0.1:4173/contacts). Bản cài mới hiển thị phiên bản 1.0.0. Lọc tên Linh, sang Projects, hoàn thành một việc rồi quay lại. Kiểm tra bộ lọc còn nguyên. Thử Simulate load failure và Retry. Projects sẽ hiện lại với một việc đã hoàn thành. Nhấn Ctrl+C để dừng. Ghi thời gian và bước gặp khó khăn. Chỉ dùng dữ liệu giả có sẵn.

## Troubleshooting · Xử lý lỗi

- 404 on clone / Lỗi clone. Ask the owner to verify private access. Never paste a token into a URL.
- Port 4173 busy / Cổng bận. Stop your previous Lab or set PORT to 4176 for the demo. Tests require 4173.
- Missing esbuild binary / Thiếu binary. Run npm ci --ignore-scripts --include=optional on the target platform.
- Separate checks / Kiểm tra riêng. Install Gitleaks 8.28 and run npx playwright install chromium firefox webkit then npm run verify in the full checkout. Requires npm registry access for audit. Browser downloads and verification are outside the timed trial.

## Feedback · Phiếu thử

Privately record one row per independent developer. No names, credentials or customer information. Success means all steps without assistance in 15 minutes. Automated runs do not count.

| Trial | Commit | OS, Node, npm | Minutes | Unassisted | Filter, task, retry | Blocker, fix and retest |
| --- | --- | --- | --- | --- | --- | --- |
| A | Pending | | | | | |
| B | Pending | | | | | |
