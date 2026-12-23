# -*- coding: utf-8 -*-
"""
يبني ملف assets/payload.bin مشفّر من محتوى content.js
التشغيل:  python build_payload.py
محتاج مرة واحدة:  pip install cryptography
"""
import json, os
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# نفس الباسورد والـ salt اللي في app.js — لو غيّرتهم هنا لازم تغيّرهم هناك كمان
PASSWORD = "GIVESITENY_27X"
SALT = b"saltynight"
ITERATIONS = 210000

def read_content(path="content.js"):
    src = open(path, encoding="utf-8").read()
    start = src.index("{", src.index("window.MY"))
    end = src.rindex("}") + 1
    return json.loads(src[start:end])

def main():
    data = read_content()
    plain = json.dumps(data, ensure_ascii=False).encode("utf-8")

    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32,
                     salt=SALT, iterations=ITERATIONS)
    key = kdf.derive(PASSWORD.encode("utf-8"))

    iv = os.urandom(12)                       # رقم عشوائي جديد كل مرة
    ct = AESGCM(key).encrypt(iv, plain, None) # ciphertext + tag

    os.makedirs("assets", exist_ok=True)
    with open(os.path.join("assets", "payload.bin"), "wb") as f:
        f.write(iv + ct)                      # أول 12 بايت = iv

    print("تم ✅  assets/payload.bin  =", len(iv) + len(ct), "بايت")

if __name__ == "__main__":
    main()
