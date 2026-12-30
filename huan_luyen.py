#!/usr/bin/env python3
"""Huấn luyện V1 và V2 rồi ghi đè mo_hinh.json.
Cách chạy:
    python3 tai_offline.py                       # tải mô hình embedding (một lần)
    pip install scikit-learn pandas numpy onnxruntime tokenizers
    python3 huan_luyen.py                        # tự tải dữ liệu vào du_lieu/
Dữ liệu tiếng Việt: github.com/trannguyenthaituan251209/vietnamese_sms_dataset (CC BY 4.0)
"""
import json, random, re, subprocess, zipfile
from pathlib import Path
import numpy as np, pandas as pd, onnxruntime as ort
from tokenizers import Tokenizer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

GOC = Path(__file__).resolve().parent
DL = GOC / "du_lieu"
ENC = GOC / "vendor/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2"

# ----- dữ liệu -----
def tai(url, dich):
    if not dich.exists():
        dich.parent.mkdir(exist_ok=True)
        subprocess.run(["curl", "-fsSL", "--retry", "10", "--retry-all-errors", "-o", str(dich), url], check=True)

# Ghim đúng phiên bản dữ liệu đã dùng để kết quả lặp lại được
VI = "https://raw.githubusercontent.com/trannguyenthaituan251209/vietnamese_sms_dataset/464a028878023598e16f2f344ee36f7d5d74257f/"
tai(VI + "train.csv", DL / "vi_train.csv")
tai(VI + "test.csv", DL / "vi_test.csv")
tai("https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip", DL / "uci.zip")
zipfile.ZipFile(DL / "uci.zip").extract("SMSSpamCollection", DL)
rng = random.Random(42)
so = lambda n: "".join(rng.choice("0123456789") for _ in range(n))
THAY = {"[PHONE]": lambda: "09" + so(8), "[BANK_ACC]": lambda: so(rng.randint(9, 14)),
        "[MONEY]": lambda: f"{rng.choice([20,50,100,150,200,500,990])*rng.choice([1,10,100])}.000đ",
        "[NUMBER]": lambda: so(rng.randint(3, 6)),
        "[TIME]": lambda: f"{rng.randint(0,23):02d}:{rng.randint(0,59):02d}",
        "[DATE]": lambda: f"{rng.randint(1,28):02d}/{rng.randint(1,12):02d}"}

def doc_vi(tep):
    d = pd.read_csv(tep, encoding="utf-8-sig").rename(columns={"message": "text"})
    d["text"] = d["text"].astype(str).map(lambda t: re.sub(r"\[(PHONE|BANK_ACC|MONEY|NUMBER|TIME|DATE)\]", lambda m: THAY[m[0]](), t))
    d["lang"] = "vi"
    return d[["text", "label", "lang"]]

goc = pd.read_csv(GOC / "du_lieu_v2.csv")[["text", "label", "lang"]]
sms = pd.read_csv(DL / "SMSSpamCollection", sep="\t", names=["label", "text"], quoting=3)
sms["label"] = (sms["label"] == "spam").astype(int); sms["lang"] = "en"
sms = pd.concat([sms[sms.label == 1].sample(300, random_state=42), sms[sms.label == 0].sample(300, random_state=42)])
df = pd.concat([goc, sms[["text", "label", "lang"]]], ignore_index=True)
train_cu, test_cu = train_test_split(df, test_size=0.3, random_state=42, stratify=df.lang + "_" + df.label.astype(str))

vi_train, vi_test = doc_vi(DL / "vi_train.csv"), doc_vi(DL / "vi_test.csv")
khoa = lambda t: re.sub(r"[\W\d_]+", "", t.lower())      # bỏ số, dấu câu để tìm tin trùng
trung = vi_train.text.map(khoa).isin(set(vi_test.text.map(khoa)))
print(f"Bỏ {trung.sum()} tin huấn luyện trùng với tin test")
train_moi = pd.concat([train_cu, vi_train[~trung], doc_vi(GOC / "du_lieu_tro_chuyen.csv")], ignore_index=True)

# ----- embedding bằng đúng bản q8 mà trình duyệt dùng -----
tok = Tokenizer.from_file(str(ENC / "tokenizer.json")); tok.enable_truncation(128); tok.no_padding()
phien = ort.InferenceSession(str(ENC / "onnx/model_quantized.onnx"), providers=["CPUExecutionProvider"])
ten_vao = {i.name for i in phien.get_inputs()}

def nhung(cac_tin):
    ra = []
    for t in cac_tin:
        e = tok.encode(t[:500])
        vao = {"input_ids": [e.ids], "attention_mask": [e.attention_mask], "token_type_ids": [e.type_ids]}
        h = phien.run(None, {k: np.array(v, dtype=np.int64) for k, v in vao.items() if k in ten_vao})[0][0]
        v = h.mean(0); ra.append(v / np.linalg.norm(v))
    return np.array(ra)

def huan_luyen(tr):
    v1 = Pipeline([("tfidf", TfidfVectorizer(analyzer="char", ngram_range=(1, 3), lowercase=True)),
                   ("clf", LogisticRegression(max_iter=1000, class_weight="balanced", C=10))]).fit(tr.text, tr.label)
    v2 = LogisticRegression(max_iter=2000, class_weight="balanced", C=10).fit(nhung(tr.text), tr.label)
    tf, clf = v1.named_steps["tfidf"], v1.named_steps["clf"]
    ds = sorted(tf.vocabulary_.items(), key=lambda kv: kv[1])
    return {"v1": {"ngrams": [k for k, _ in ds], "idf": [round(float(x), 6) for x in tf.idf_],
                   "coef": [round(float(x), 6) for x in clf.coef_[0]], "intercept": float(clf.intercept_[0]), "ngram_range": [1, 3]},
            "v2": {"coef": [round(float(x), 6) for x in v2.coef_[0]], "intercept": float(v2.intercept_[0]),
                   "encoder": "Xenova/paraphrase-multilingual-MiniLM-L12-v2"}}

if __name__ == "__main__":
    moi = huan_luyen(train_moi)
    (GOC / "mo_hinh.json").write_text(json.dumps(moi, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Số tin huấn luyện: cũ", len(train_cu), "-> mới", len(train_moi))
