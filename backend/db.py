#Работа с SQLite. 
#Две базы: 1)Для отзывов 2)Для заявок на полёт.
import sqlite3
from contextlib import contextmanager
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_DIR = BASE_DIR / "database"
DB_PATH = DB_DIR / "sovinye_tropy.db"          #отзывы и контакты
FLIGHT_DB_PATH = DB_DIR / "flight_requests.db"  #заявки из формы "Полетели"

SCHEMA = """
CREATE TABLE IF NOT EXISTS reviews (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
    rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment      TEXT    NOT NULL CHECK (length(comment) BETWEEN 1 AND 300),
    date         TEXT    NOT NULL,
    created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
    is_published INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_reviews_created
    ON reviews (created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS contacts (
    id       INTEGER PRIMARY KEY CHECK (id = 1),
    telegram TEXT NOT NULL DEFAULT '',
    email    TEXT NOT NULL DEFAULT '',
    phone    TEXT NOT NULL DEFAULT '',
    address  TEXT NOT NULL DEFAULT ''
);

INSERT OR IGNORE INTO contacts (id, telegram, email, phone, address)
VALUES (1, '@SOVINIVETROPI', 'SOVINIVETROPI@GMAIL.COM', '+ 7 777 777 77 77', '');
"""

FLIGHT_SCHEMA = """
CREATE TABLE IF NOT EXISTS flight_requests (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
    phone      TEXT NOT NULL CHECK (length(phone) BETWEEN 1 AND 30),
    email      TEXT NOT NULL CHECK (length(email) BETWEEN 1 AND 254),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

SEED_REVIEWS = [
    ("Иванов Иван Иванович", 3, "Путешествие получилось замечательным! Маршрут был продуман до мелочей, а впечатления останутся с нами надолго.", "2026-12-20"),
    ("Петрова Анна Сергеевна", 3, "Очень понравилась организация поездки. Увидели красивые места, отдохнули и узнали много нового.", "2026-12-20"),
    ("Смирнов Алексей", 3, "Всё прошло спокойно и комфортно. Спасибо команде за внимательное отношение и интересный маршрут!", "2026-12-20"),
    ("Кузнецова Мария", 3, "Получили массу ярких впечатлений. Обязательно отправимся в путешествие с «Совиными тропами» ещё раз.", "2026-12-20"),
    ("Соколова Елена Андреевна", 5, "Спасибо за чудесную организацию путешествия! Всё было комфортно, интересно и продумано до мелочей.", "2026-12-20"),
    ("Кузнецов Дмитрий Олегович", 5, "Отличный маршрут, красивые места и замечательная атмосфера. Обязательно отправимся в путешествие снова!", "2026-12-20"),
]


@contextmanager
def connect(path=DB_PATH):
    #Открывает соединение с нужной базой, коммитит при успехе и откатывает при ошибке.
    DB_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    #Создаёт таблицы в обеих базах, если их нет.
    with connect(DB_PATH) as conn:
        conn.executescript(SCHEMA)
    with connect(FLIGHT_DB_PATH) as conn:
        conn.executescript(FLIGHT_SCHEMA)


def run_seed():
    #Добавляет тестовые отзывы, только если таблица пуста.
    with connect(DB_PATH) as conn:
        count = conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]
        if count == 0:
            conn.executemany(
                "INSERT INTO reviews (name, rating, comment, date) VALUES (?, ?, ?, ?)",
                SEED_REVIEWS,
            )


def get_reviews(limit=100):
    with connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT id, name, rating, comment, date FROM reviews "
            "WHERE is_published = 1 "
            "ORDER BY created_at DESC, id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_review(review_id):
    with connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT id, name, rating, comment, date FROM reviews WHERE id = ?",
            (review_id,),
        ).fetchone()
    return dict(row) if row else None


def insert_review(name, rating, comment, date):
    with connect(DB_PATH) as conn:
        cursor = conn.execute(
            "INSERT INTO reviews (name, rating, comment, date) VALUES (?, ?, ?, ?)",
            (name, rating, comment, date),
        )
        review_id = cursor.lastrowid
    return get_review(review_id)


def insert_flight_request(name, phone, email):
    with connect(FLIGHT_DB_PATH) as conn:
        cursor = conn.execute(
            "INSERT INTO flight_requests (name, phone, email) VALUES (?, ?, ?)",
            (name, phone, email),
        )
        return cursor.lastrowid


def get_contacts():
    with connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT telegram, email, phone, address FROM contacts WHERE id = 1"
        ).fetchone()
    return dict(row) if row else {}