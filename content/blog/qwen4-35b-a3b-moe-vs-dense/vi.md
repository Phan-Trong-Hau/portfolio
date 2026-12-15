---
title: "Qwen4-35B-A3B: vì sao một model 35B lại chạy nhanh như model 3B"
date: 2026-12-15
description: So sánh model dense thông thường với Qwen4-35B-A3B (MoE, attention lai, n-gram table, MTP) để hiểu vì sao nó chạy được trên máy cá nhân và điều đó đổi gì cho người làm hạ tầng AI.
tags: [ai, llm, infra, moe]
home: true
cover: cover.webp
---

Đầu tháng 12/2026, Qwen phát hành Qwen4-35B-A3B với giấy phép Apache 2.0. Chỉ sau vài ngày, cộng đồng chạy local đã đăng số đo trên đủ loại máy, từ RTX 3060 12GB đến Mac M5 Max. Điều khiến mọi người chú ý là một model có chất lượng cạnh tranh với model dense cỡ 27B lại sinh chữ nhanh gần bằng một model 3B. Bài này giải thích vì sao có thể như vậy, bằng cách đặt nó cạnh một model dense thông thường, và mình rút ra những điều người làm hạ tầng AI cần nắm.

## Đọc tên model: 35B-A3B nghĩa là gì

- **35B** là tổng số tham số của phần "não" chính. Đây là con số quyết định **cần bao nhiêu bộ nhớ** để chứa model.
- **A3B** (Active 3B) là số tham số thực sự được dùng để tính **mỗi token**. Đây là con số quyết định **mỗi token tốn bao nhiêu phép tính và bao nhiêu byte phải đọc**.

Với model dense, hai con số này bằng nhau: model 27B dùng đủ 27B tham số cho mọi token. Với Qwen4-35B-A3B, chúng cách nhau hơn 10 lần. Mọi khác biệt về tốc độ đều bắt nguồn từ đây.

Lưu ý nhỏ về số liệu: model card ghi "35B, 3B activated, cộng thêm 20B n-gram embedding và 2B cho MTP", tức file thực tế khoảng 57B tham số. Blog của Hugging Face viết cùng nhóm Qwen thì ước tính khoảng 3,8B tham số active mỗi token. Trong bài mình dùng "khoảng 3–4B active".

## Model dense hoạt động thế nào

Một model dense giống một nhân viên làm mọi việc: mỗi token đi qua tất cả các lớp, và ở mỗi lớp nhân với toàn bộ ma trận trọng số.

Khi sinh chữ (decode), mỗi bước chỉ tạo ra một token, nên GPU không bị giới hạn bởi sức tính mà bởi **tốc độ đọc trọng số từ bộ nhớ**. Một cách ước lượng thô nhưng rất hữu ích:

> Tốc độ sinh chữ (token/giây, một request) ≈ băng thông bộ nhớ ÷ số byte trọng số phải đọc cho mỗi token.

Model dense 27B lượng tử hoá 4-bit có khoảng 15GB trọng số. Mỗi token phải đọc gần hết 15GB đó. Trên một card có băng thông khoảng 1TB/s, trần lý thuyết chỉ khoảng 60 token/giây, thực tế thấp hơn. Muốn nhanh hơn chỉ có hai cách: card có băng thông cao hơn, hoặc model nhỏ hơn (và thường kém hơn).

## Qwen4-35B-A3B khác ở bốn điểm

### 1. Mixture of Experts: mỗi token chỉ gọi vài chuyên gia

Mỗi lớp feed-forward của Qwen4-35B-A3B có **256 expert** nhỏ. Một bộ định tuyến (router) chọn **8 expert** cho từng token, cộng thêm **1 expert dùng chung** mà token nào cũng qua. Phần còn lại, gần 97% số expert của lớp đó, nằm yên trong bộ nhớ và không được đọc.

Quay lại công thức ở trên: số byte phải đọc mỗi token giờ chỉ tương ứng khoảng 3–4B tham số, không phải 35B. Ở 4-bit, đó là khoảng 2GB thay vì 15GB của model dense 27B. Đó là lý do một bài đo cộng đồng trên H200 ghi nhận khoảng **354 token/giây** cho Qwen4-35B-A3B so với khoảng **50 token/giây** cho Qwen3.8-27B dense (số đo từ một nguồn duy nhất, nên xem như tham khảo).

Cái giá phải trả: **bộ nhớ vẫn phải chứa đủ 35B**, vì token tiếp theo có thể gọi expert khác. MoE tiết kiệm băng thông và phép tính, không tiết kiệm dung lượng.

### 2. Attention lai: phần lớn các lớp không có KV cache phình theo độ dài

Model dense truyền thống dùng full attention ở mọi lớp. Mỗi token mới phải nhìn lại toàn bộ token trước đó, và KV cache tăng tuyến tính theo độ dài ngữ cảnh. Với ngữ cảnh dài, KV cache có thể lớn hơn cả trọng số.

Qwen4-35B-A3B có 40 lớp, xếp theo mẫu **3 lớp Gated DeltaNet rồi 1 lớp Qwen Sparse Attention**, lặp 10 lần:

- **Gated DeltaNet** (30 lớp) là một dạng linear attention. Thay vì lưu lại mọi token, nó nén lịch sử vào một trạng thái có **kích thước cố định**. Ngữ cảnh 1 nghìn hay 1 triệu token thì trạng thái vẫn bằng nhau.
- **Qwen Sparse Attention** (10 lớp) vẫn có KV cache, nhưng mỗi truy vấn chỉ chọn đọc khoảng 2.048 token liên quan nhất (512 khối) thay vì toàn bộ.

Kết quả là ngữ cảnh gốc **1.048.576 token** trở nên khả thi trên phần cứng bình thường. Một bài đo trên Mac M1 Ultra ghi nhận khoảng 100 token/giây ở ngữ cảnh 1K và vẫn còn khoảng 37 token/giây ở độ sâu gần 1 triệu token (một nguồn).

### 3. Bảng n-gram 20B có thể nằm ngoài GPU

Ở lớp thứ 2, model tra một bảng embedding n-gram (bigram, trigram) khoảng 20B tham số. Mỗi token chỉ đọc vài hàng của bảng này, nên nó không cần nằm trong VRAM. Theo các hướng dẫn chạy, vLLM để bảng này ở RAM của máy chủ, còn bản chạy local có thể để trên SSD và đọc qua mmap. Nhờ vậy, bản 3-bit chạy được với khoảng 18GB RAM+VRAM cộng khoảng 20GB SSD trống.

### 4. MTP: đoán trước vài token rồi kiểm tra một lượt

Model có thêm một lớp **Multi-Token Prediction** nhỏ, dùng làm bản nháp cho speculative decoding: lớp nhỏ đoán trước 2–3 token, model chính kiểm tra cả cụm trong một lượt và giữ những token đoán đúng. Blog Hugging Face ghi nhận MTP giúp tốc độ sinh chữ của llama.cpp trên Apple M5 tăng khoảng 22%. Model card cũng ghi lớp MTP được thay bản mới ngày 7/12, nên số đo trước ngày đó có thể đã cũ.

## Đặt cạnh nhau

| | Model dense ~27B | Qwen4-35B-A3B | Ý nghĩa |
|---|---|---|---|
| Tham số dùng cho mỗi token | ~27B (toàn bộ) | ~3–4B | Ít byte phải đọc hơn nhiều, nên decode nhanh hơn nhiều |
| Tham số phải chứa trong bộ nhớ | ~27B | 35B + bảng n-gram 20B (có thể để ngoài GPU) + MTP 2B | Vẫn cần nhiều RAM/VRAM, nhưng chia được tầng GPU / RAM / SSD |
| Attention | Full attention mọi lớp | 30 lớp linear + 10 lớp sparse | KV cache nhỏ, ngữ cảnh 1M token khả thi |
| Tăng tốc decode | Cần model nháp riêng | MTP tích hợp sẵn | Speculative decoding "miễn phí" |
| Đo trên H200, một request | ~50 token/giây (Qwen3.8-27B) | ~330–354 token/giây | Số từ blog HF và một bài đo cộng đồng |
| Card 24GB phổ thông | Vừa ở 4-bit, chậm | Vừa ở 3-bit, đẩy một phần ra RAM | RTX 3090 + RAM DDR4 đạt khoảng 110 token/giây khi tinh chỉnh (một nguồn) |

## Vì sao nó làm cộng đồng chạy local bùng nổ

1. **Phần cứng phổ thông là đủ.** Trước đây, muốn chất lượng ngang model 27B thì phải chấp nhận vài chục token/giây trên card cao cấp. Giờ một RTX 3060 12GB kèm RAM thường cũng đạt 30–40 token/giây (một nguồn), và Mac có bộ nhớ hợp nhất lớn thì rất hợp.
2. **Hỗ trợ từ ngày đầu.** vLLM, SGLang, llama.cpp, MLX, Ollama và Transformers đều có bản chạy ngay khi phát hành, kèm GGUF, MLX và FP8 chính thức. Người dùng không phải đợi vài tuần như các kiến trúc mới trước đây.
3. **Apache 2.0.** Doanh nghiệp được dùng thương mại, tinh chỉnh và tự host mà không vướng điều khoản riêng.
4. **Đủ tốt cho việc thật.** Model nhận text, ảnh, video, có chế độ suy nghĩ với nhiều mức, gọi tool, và có ngữ cảnh 1M token. Theo blog HF, chất lượng tương đương Qwen3.8-Flash-Next. Artificial Analysis xếp nó đứng đầu trong nhóm model open-weight cùng cỡ (theo một bản tin dẫn lại).
5. **Chi phí suy luận cho agent.** Agent gọi model hàng chục lần cho một tác vụ. Tốc độ decode cao trên phần cứng rẻ làm thay đổi hẳn bài toán chi phí.

## Những điểm cần dè chừng

- **Bộ nhớ vẫn là giới hạn.** "3B active" không có nghĩa là chạy trên máy 8GB. Bản 4-bit cần khoảng 30–35GB tổng cộng.
- **Ưu thế giảm khi tải cao.** Với một request, mỗi token chỉ chạm vài expert. Khi gộp hàng chục request thành một batch, các token khác nhau gọi các expert khác nhau, nên GPU phải đọc gần như toàn bộ trọng số. Lợi thế băng thông thu hẹp lại, và lúc đó cách chia expert lên nhiều GPU (expert parallelism) mới quan trọng.
- **Nói nhiều.** Một đánh giá ghi nhận câu trả lời dài hơn khoảng 82% so với trung vị các model cùng nhóm. Nhiều token hơn nghĩa là chậm hơn và tốn hơn, dù mỗi token rẻ.
- **Chất lượng chưa được kiểm chứng đủ.** Một bài đánh giá cộng đồng gặp lỗi lẫn ngôn ngữ, bịa trích dẫn pháp lý và gọi tool thất bại ở mức suy nghĩ cao. Hãy chạy eval trên bài toán của bạn trước khi đổi model.
- **Phần mềm còn non.** Nhiều engine mới chỉ hỗ trợ ở nhánh chính chưa phát hành, cờ cấu hình thay đổi, và tham số tắt suy nghĩ giữa các nguồn còn ghi khác nhau (`off` hay `none`).

## Kết lại

Model dense đặt cược vào "mọi tham số cho mọi token". Qwen4-35B-A3B tách hai câu hỏi vốn dính liền: **model biết bao nhiêu** (tổng tham số, nằm trong bộ nhớ) và **mỗi token tốn bao nhiêu** (tham số active, quyết định tốc độ). Cộng thêm attention lai để ngữ cảnh dài không làm nổ bộ nhớ, bảng n-gram đẩy được ra ngoài GPU, và MTP để đoán trước token, nó cho chất lượng gần model lớn với tốc độ gần model nhỏ.

Với người làm hạ tầng, bài học không chỉ nằm ở model này: khi lên kế hoạch phần cứng, hãy tính **dung lượng theo tổng tham số** và **tốc độ theo tham số active**, rồi đo lại trên chính khối lượng công việc của mình.

*Số liệu lấy từ model card Qwen4-35B-A3B và blog "Welcome Qwen 4" trên Hugging Face, cùng các bài đo cộng đồng (Thomas Wilde Tech, Yotta Labs, Contabo, Notebookcheck). Những con số chỉ có một nguồn đã được ghi chú trong bài.*
