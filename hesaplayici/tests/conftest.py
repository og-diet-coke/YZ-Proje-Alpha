import os

# Testler kullanıcının hesaplayici/.env dosyasını OKUMAZ (uzak DB'ye / Storage'a istemeden bağlanılmasın).
os.environ["ALPHA_NO_DOTENV"] = "1"
