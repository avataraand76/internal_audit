# API điểm và tiền thưởng KSNB cho Tiện ích nội bộ

## Lấy điểm và tiền thưởng

```
GET <địa chỉ backend KSNB>/integration/daily-scores
x-api-key: <INTEGRATION_API_KEY trong backend/.env của KSNB>
```

**Đang test:** KSNB chưa đặt `INTEGRATION_API_KEY` thì chỉ cần đường dẫn, không cần header `x-api-key`. Đặt khoá
trước khi chạy thật.

Gọi từ **server** của Tiện ích, không gọi từ trình duyệt: ai mở F12 cũng đọc được khoá, mà khoá xem được
tiền thưởng của mọi NLĐ.

| Tham số | Ý nghĩa |
|---|---|
| `date` | Một ngày, `YYYY-MM-DD` |
| `from`, `to` | Khoảng ngày (thay cho `date`), tối đa 31 ngày. Dùng khi tính lũy kế |
| `ma_nv` | Một NLĐ, vd `00533`. Bỏ hẳn tham số này = mọi NLĐ |

Ví dụ `?date=2026-12-01&ma_nv=00533`:

```json
{
  "success": true,
  "message": "",
  "data": {
    "from": "2026-12-01",
    "to": "2026-12-01",
    "max_score": 10,
    "items": [
      {
        "date": "2026-12-01",
        "ma_nv": "00533",
        "ten_nv": "NGUYỄN HOÀNG TÂN",
        "id_bo_phan": 31,
        "ten_bo_phan": "CHUYỀN 15",
        "score": 10,
        "bonus": 8000,
        "leave": null,
        "additions": [
          {
            "id_checklist": 4,
            "name_checklist": "Tiêu chí tuân thủ trong chuyền",
            "id_group": 7,
            "name_group": "Nhóm trật tự nội vụ",
            "add_points": 4
          }
        ],
        "deductions": [],
        "response": null
      }
    ]
  }
}
```

- `score`: điểm trong ngày. `bonus`: tiền thưởng trong ngày (đồng).
- `leave`: lý do nghỉ. Người nghỉ có `score` = `null`, `bonus` = 0.
- `additions`: nhóm tiêu chí NLĐ đạt hết, `add_points` là điểm được cộng của nhóm. Mỗi nhóm trong phiếu chỉ nằm ở
  `additions` hoặc `deductions`. Người nghỉ, tổ trưởng, quản lý: mảng rỗng. **Tổng điểm luôn lấy từ `score`**, không
  tự cộng `add_points`: hai số chỉ bằng nhau khi điểm của các nhóm trong phiếu cộng lại đúng 10.
- `deductions`: nhóm tiêu chí bị trừ, kèm `criteria` là các tiêu chí không đạt của nhóm đó:

  ```json
  {
    "id_checklist": 3,
    "name_checklist": "Khu vực đầu chuyền may",
    "id_group": 6,
    "name_group": "QMS",
    "deduct_points": 2,
    "criteria": [
      {
        "id_criteria": 20,
        "codename": "4.4",
        "name_criteria": "Công nhân không thực hiện đúng quy định về đồng phục",
        "failed_items": ["a. Không đeo thẻ", "d. Không đeo khẩu trang"]
      }
    ]
  }
  ```

  `codename` là số thứ tự của tiêu chí trong checklist lúc mở phiếu (nhóm 1, tiêu chí 2 → `1.2`).
  Phiếu chỉ có một nhóm của checklist thì nhóm đó luôn là số 1.
  `name_criteria` là câu nói rõ lỗi, KSNB nhập ở trang Cấu hình tiêu chí ("Câu gửi sang Tiện ích"); chưa nhập thì là
  câu hỏi chấm điểm. KSNB sửa câu này thì ngày cũ cũng đổi theo, điểm không đổi.
  `failed_items` là các mục con không đạt, mảng rỗng nếu tiêu chí không có mục con. Câu của từng mục cũng nhập ở
  trang Cấu hình tiêu chí; chưa nhập thì là nguyên văn mục con ("a. Đeo thẻ" nghĩa là chưa đeo thẻ).
  `deduct_points` là điểm trừ của **cả nhóm**: không đạt nhiều tiêu chí cùng nhóm cũng chỉ trừ một lần.
  Phiếu chấm trước khi có checklist (28/12/2026): `id_checklist`, `name_checklist` là `null`, `name_group` là tên
  hạng mục cũ.
- `response`: NLĐ đã phản hồi điểm ngày đó chưa. `null` = chưa; có rồi thì là `{ agreed, reason, at, reviewed_at }`.
  `reviewed_at`: lần không đồng ý đó đã được tổ trưởng và KSNB xem xét xong lúc nào, `null` = chưa.

**`items` rỗng không có nghĩa là 0 đồng**: điểm ngày đó chưa được chốt (tổ trưởng khoá phiếu thì điểm được
chốt; tạm thời không cần KSNB khoá), hoặc người đó không có trong phiếu. Nên hiện "Chưa có" thay vì 0.

**Số của ngày cũ có thể đổi**: admin KSNB mở khoá phiếu để chấm lại thì ngày đó tạm mất khỏi kết quả cho tới
khi xác nhận lại. Nếu Tiện ích lưu số về DB của mình thì cần lấy lại trước khi chốt lương.

## NLĐ phản hồi điểm

```
POST <địa chỉ backend KSNB>/integration/daily-scores/response
Content-Type: application/json
```

Không đồng ý:

```json
{ "date": "2026-12-03", "ma_nv": "00830", "agreed": false, "reason": "Hàng đã kiểm tra trước khi chuyển" }
```

Đồng ý:

```json
{ "date": "2026-12-03", "ma_nv": "00830", "agreed": true }
```

| Trường | Ý nghĩa |
|---|---|
| `date` | Ngày của điểm, `YYYY-MM-DD` |
| `ma_nv` | NLĐ phản hồi. **Lấy từ tài khoản đang đăng nhập trên server Tiện ích**, không lấy từ dữ liệu trình duyệt gửi lên, nếu không người này phản hồi thay người khác được |
| `agreed` | `true` = đồng ý, `false` = không đồng ý (kiểu boolean, không phải chuỗi) |
| `reason` | Nội dung không đồng ý, bắt buộc khi `agreed` = `false`, tối đa 1000 ký tự. Đồng ý thì bỏ qua |

Thành công thì `data` là điểm của ngày đó, cùng dạng với một dòng `items` ở trên, kèm `response` vừa lưu.

- Gửi lại được, lần sau thay lần trước. KSNB vẫn giữ đủ các lần gửi.
- Không đồng ý thì KSNB tự gửi thông báo cho người phụ trách bộ phận đã chấm. Kiểm soát viên và admin chỉ nhận khi
  chính người phụ trách, tổ trưởng, quản lý không đồng ý điểm của mình. Gửi lại đúng lý do cũ thì không báo thêm.
- Không đồng ý **không tự đổi điểm**. Tổ trưởng và KSNB xem xét lại, sửa lỗi của người đó nếu cần, mỗi bên chốt một
  lần. Đủ hai bên thì KSNB gọi sang Tiện ích (xem phần dưới). Tạm thời chỉ tổ trưởng chấm và xem xét, KSNB chỉ xem:
  tổ trưởng chốt là xong. Riêng tổ trưởng, quản lý không đồng ý điểm của chính mình thì KSNB chốt.
- Phiếu xác nhận lại thì `response` về `null`: NLĐ xem điểm mới và phản hồi lại. Riêng lần không đồng ý còn đang
  xem xét thì vẫn giữ (`reviewed_at` = `null`) cho tới khi hai bên chốt.

## KSNB báo đã xem xét xong

Hai bên đã chốt thì KSNB gọi:

```
POST <TIEN_ICH_API_URL>/api/integration/daily-scores/reviewed
x-api-key: <TRAT_TU_INTEGRATION_KEY trong backend/.env của KSNB>

{ "date": "2026-12-01", "ma_nv": "00945" }
```

Lời gọi không kèm điểm: Tiện ích gọi lại `GET /integration/daily-scores` để lấy điểm mới của ngày đó. Trả mã 2xx là đã
nhận. Lỗi thì KSNB chỉ ghi lại lỗi (`send_error`), chưa tự gửi lại; `reviewed_at` trong `GET` vẫn cho biết đã xem xét
xong. Cùng một người, cùng một ngày có thể được báo nhiều lần.

## Lỗi

Luôn có dạng `{ "success": false, "message": "...", "data": null }`.

| Mã | Khi nào |
|---|---|
| 400 | Thiếu / sai ngày, quá 31 ngày, `ma_nv` không hợp lệ; phản hồi thiếu lý do, hoặc ngày đó NLĐ nghỉ |
| 401 | KSNB có đặt khoá mà thiếu hoặc sai `x-api-key` |
| 404 | Phản hồi ngày chưa có điểm được xác nhận |
| 409 | KSNB vừa thay đổi phiếu lúc gửi phản hồi: tải lại điểm rồi gửi lại |

## Mẫu cho server Tiện ích

Thêm `KSNB_API_URL` và `KSNB_API_KEY` vào `server/.env`, rồi tạo `server/service/ksnbService.js`:

```js
const axios = require("axios");

// → { score, bonus, leave, deductions, ... } hoặc null nếu KSNB chưa có điểm ngày đó
const getDailyScore = async (ma_nv, date) => {
  const { data } = await axios.get(`${process.env.KSNB_API_URL}/integration/daily-scores`, {
    params: { date, ma_nv },
    headers: { "x-api-key": process.env.KSNB_API_KEY },
    timeout: 5000,
  });
  return data.data.items[0] || null;
};

// Lỗi nhập liệu (thiếu lý do...): thông báo cho NLĐ nằm ở error.response.data.message
const respondDailyScore = async ({ ma_nv, date, agreed, reason }) => {
  const { data } = await axios.post(
    `${process.env.KSNB_API_URL}/integration/daily-scores/response`,
    { ma_nv, date, agreed, reason },
    { headers: { "x-api-key": process.env.KSNB_API_KEY }, timeout: 5000 }
  );
  return data.data;
};

module.exports = { getDailyScore, respondDailyScore };
```

Nơi gọi nên bắt lỗi riêng: KSNB không trả lời thì phiếu lương vẫn mở được, chỉ dòng thưởng KSNB báo chưa lấy
được.
