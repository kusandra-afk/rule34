import os
import base64

try:
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
    from cryptography.hazmat.primitives import padding

    def aes_encrypt(key: bytes, plaintext_str: str) -> str:
        iv = os.urandom(16)
        padder = padding.PKCS7(128).padder()
        padded = padder.update(plaintext_str.encode('utf-8')) + padder.finalize()
        cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
        encryptor = cipher.encryptor()
        ct = encryptor.update(padded) + encryptor.finalize()
        return base64.b64encode(iv + ct).decode('utf-8')

    def aes_decrypt(key: bytes, b64_ciphertext: str) -> str:
        raw = base64.b64decode(b64_ciphertext)
        iv = raw[:16]
        ct = raw[16:]
        cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
        decryptor = cipher.decryptor()
        padded = decryptor.update(ct) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return (unpadder.update(padded) + unpadder.finalize()).decode('utf-8')

    def get_secure_random_bytes(n: int) -> bytes:
        return os.urandom(n)

except ImportError:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
    from Crypto.Random import get_random_bytes

    def aes_encrypt(key: bytes, plaintext_str: str) -> str:
        iv = get_random_bytes(16)
        cipher = AES.new(key, AES.MODE_CBC, iv)
        padded = pad(plaintext_str.encode('utf-8'), AES.block_size)
        ct = cipher.encrypt(padded)
        return base64.b64encode(iv + ct).decode('utf-8')

    def aes_decrypt(key: bytes, b64_ciphertext: str) -> str:
        raw = base64.b64decode(b64_ciphertext)
        iv = raw[:16]
        ct = raw[16:]
        cipher = AES.new(key, AES.MODE_CBC, iv)
        return unpad(cipher.decrypt(ct), AES.block_size).decode('utf-8')

    def get_secure_random_bytes(n: int) -> bytes:
        return get_random_bytes(n)
