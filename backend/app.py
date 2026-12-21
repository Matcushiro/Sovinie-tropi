#Flask-сервер: отдаёт лендинг и API для отзывов, контактов и заявок.
import re
import sys
import time
from collections import defaultdict, deque
from datetime import date
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

import db

SITE_DIR = Path(__file__).resolve().parent.parent / "site"

NAME_MAX_LEN = 150
COMMENT_MAX_LEN = 300
# Буквы (рус/лат), пробелы, дефис, апостроф, точка
NAME_RE = re.compile(r"[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё\s'.\-]*")
# Телефон: цифры, пробелы, скобки, дефисы и плюс в начале
PHONE_RE = re.compile(r"\+?[\d\s()\-]+")
EMAIL_RE = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")

# Защита от спама: не более RATE_LIMIT отправок с одного IP за RATE_WINDOW секунд
RATE_LIMIT = 5
RATE_WINDOW = 600
_post_log = defaultdict(deque)

app = Flask(__name__, static_folder=str(SITE_DIR), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024  # максимум 16 КБ на запрос

db.init_db()


#Сайт
@app.route("/")
def index():
    return send_from_directory(SITE_DIR, "header.html")


#Вспомогательные функции
def api_error(message, status):
    return jsonify({"error": message}), status


def is_rate_limited(key):
    now = time.time()
    log = _post_log[key]
    while log and now - log[0] > RATE_WINDOW:
        log.popleft()
    if len(log) >= RATE_LIMIT:
        return True
    log.append(now)
    return False


def validate_review(data):
    #Возвращает (очищенные данные, None) или (None, текст ошибки).
    if not isinstance(data, dict):
        return None, "Ожидается JSON-объект."

    name = str(data.get("name") or "").strip()
    comment = str(data.get("comment") or "").strip()
    rating_raw = data.get("rating")

    if not name or len(name) > NAME_MAX_LEN or not NAME_RE.fullmatch(name):
        return None, "Укажите корректное Ф.И.О. (только буквы, пробелы и дефис)."

    try:
        rating = int(rating_raw)
    except (TypeError, ValueError):
        rating = 0
    if isinstance(rating_raw, bool) or not 1 <= rating <= 5:
        return None, "Оценка должна быть целым числом от 1 до 5."

    if not comment or len(comment) > COMMENT_MAX_LEN:
        return None, f"Комментарий должен быть от 1 до {COMMENT_MAX_LEN} символов."

    return {
        "name": name,
        "rating": rating,
        "comment": comment,
        "date": date.today().isoformat(),  #дату задаёт сервер, а не браузер
    }, None


def validate_flight_request(data):
    #Возвращает (очищенные данные, None) или (None, текст ошибки).
    if not isinstance(data, dict):
        return None, "Ожидается JSON-объект."

    name = str(data.get("name") or "").strip()
    phone = str(data.get("phone") or "").strip()
    email = str(data.get("email") or "").strip()

    if not name or len(name) > NAME_MAX_LEN or not NAME_RE.fullmatch(name):
        return None, "Укажите корректное Ф.И.О."

    digits = re.sub(r"\D", "", phone)
    if not PHONE_RE.fullmatch(phone) or not 10 <= len(digits) <= 15:
        return None, "Укажите корректный номер телефона."

    if len(email) > 254 or not EMAIL_RE.fullmatch(email):
        return None, "Введите корректный адрес электронной почты."

    return {"name": name, "phone": phone, "email": email}, None


#API
@app.get("/api/reviews")
def list_reviews():
    limit = request.args.get("limit", default=100, type=int) or 100
    limit = max(1, min(limit, 100))
    return jsonify({"reviews": db.get_reviews(limit)})


@app.post("/api/reviews")
def create_review():
    if is_rate_limited("review:" + (request.remote_addr or "unknown")):
        return api_error("Слишком много отзывов. Попробуйте позже.", 429)

    review, error = validate_review(request.get_json(silent=True))
    if error:
        return api_error(error, 400)

    saved = db.insert_review(**review)
    return jsonify(saved), 201


@app.post("/api/flight-requests")
def create_flight_request():
    if is_rate_limited("flight:" + (request.remote_addr or "unknown")):
        return api_error("Слишком много заявок. Попробуйте позже.", 429)

    data, error = validate_flight_request(request.get_json(silent=True))
    if error:
        return api_error(error, 400)

    request_id = db.insert_flight_request(**data)
    return jsonify({"id": request_id, "status": "ok"}), 201


@app.get("/api/contacts")
def get_contacts():
    return jsonify(db.get_contacts())


#Запуск
if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "seed":
        db.run_seed()
        print("Тестовые отзывы добавлены (если таблица была пуста).")
    else:
        app.run(host="127.0.0.1", port=5000, debug=True)