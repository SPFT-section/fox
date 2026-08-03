"""
SECTiN — real backend
Real login accounts: SQLite users, hashed passwords, server sessions,
and per-user syncing of favorites / history / settings.
"""
import os
import time
import secrets
import sqlite3
import json
from functools import wraps

from werkzeug.utils import secure_filename

from flask import Flask, request, session, jsonify, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, 'uploads')
DB_PATH = os.path.join(BASE_DIR, 'section.db')
app = Flask(__name__)
app.secret_key = os.environ.get('SECTIN_SECRET', 'section-src-change-me')


def get_db():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    return db


def init_db():
    db = sqlite3.connect(DB_PATH)
    db.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            display TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            bio TEXT DEFAULT '',
            created INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS user_data (
            user_id INTEGER PRIMARY KEY,
            favorites TEXT NOT NULL DEFAULT '[]',
            history TEXT NOT NULL DEFAULT '{}',
            settings TEXT NOT NULL DEFAULT '{}'
        );
        CREATE TABLE IF NOT EXISTS novels (
            id TEXT PRIMARY KEY,
            author_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            jp TEXT DEFAULT '',
            genres TEXT NOT NULL DEFAULT '[]',
            tags TEXT NOT NULL DEFAULT '[]',
            desc TEXT DEFAULT '',
            cover TEXT DEFAULT '',
            status TEXT DEFAULT 'draft',
            views INTEGER DEFAULT 0,
            rating REAL DEFAULT 0,
            tickets INTEGER DEFAULT 0,
            created INTEGER NOT NULL,
            updated INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chapters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            novel_id TEXT NOT NULL,
            number INTEGER NOT NULL,
            title TEXT DEFAULT '',
            body TEXT DEFAULT '',
            created INTEGER NOT NULL,
            UNIQUE(novel_id, number)
        );
    ''')
    db.commit()
    db.close()


def current_user():
    uid = session.get('user_id')
    if not uid:
        return None
    return get_db().execute('SELECT * FROM users WHERE id = ?', (uid,)).fetchone()


def login_required(f):
    @wraps(f)
    def wrapper(*a, **kw):
        if not current_user():
            return jsonify({'ok': False, 'error': 'Not logged in.'}), 401
        return f(*a, **kw)
    return wrapper


def payload(user):
    favs, hist, sets = [], {}, {}
    try:
        row = get_db().execute('SELECT * FROM user_data WHERE user_id = ?', (user['id'],)).fetchone()
        if row:
            favs = json.loads(row['favorites'] or '[]')
            hist = json.loads(row['history'] or '{}')
            sets = json.loads(row['settings'] or '{}')
    except Exception:
        pass
    return {
        'ok': True,
        'user': {'username': user['username'], 'display': user['display'],
                 'email': user['email'], 'bio': user['bio']},
        'favorites': favs,
        'history': hist,
        'settings': sets,
    }


def save_data(uid, favorites, history, settings):
    db = get_db()
    db.execute(
        'INSERT INTO user_data (user_id, favorites, history, settings) VALUES (?,?,?,?) '
        'ON CONFLICT(user_id) DO UPDATE SET '
        'favorites=excluded.favorites, history=excluded.history, settings=excluded.settings',
        (uid, json.dumps(favorites), json.dumps(history), json.dumps(settings)))
    db.commit()


# ---------------- Auth API ----------------
@app.route('/api/register', methods=['POST'])
def api_register():
    d = request.get_json(silent=True) or {}
    username = (d.get('username') or '').strip().lower()
    email = (d.get('email') or '').strip().lower()
    password = d.get('password') or ''
    if not username or not email or not password:
        return jsonify({'ok': False, 'error': 'All fields are required.'})
    if len(password) < 6:
        return jsonify({'ok': False, 'error': 'Password must be at least 6 characters.'})
    display = username[:1].upper() + username[1:]
    db = get_db()
    try:
        cur = db.execute(
            'INSERT INTO users (username, display, email, password, created) VALUES (?,?,?,?,?)',
            (username, display, email, generate_password_hash(password), int(time.time())))
        uid = cur.lastrowid
        db.commit()
    except sqlite3.IntegrityError:
        return jsonify({'ok': False, 'error': 'Username or email already exists.'})
    user = db.execute('SELECT * FROM users WHERE id = ?', (uid,)).fetchone()
    session['user_id'] = uid
    return jsonify(payload(user)), 201


@app.route('/api/login', methods=['POST'])
def api_login():
    d = request.get_json(silent=True) or {}
    ident = (d.get('identifier') or '').strip()
    password = d.get('password') or ''
    db = get_db()
    user = db.execute('SELECT * FROM users WHERE username = ? OR email = ?', (ident, ident.lower())).fetchone()
    if not user:
        return jsonify({'ok': False, 'error': 'User not found.'}), 401
    if not check_password_hash(user['password'], password):
        return jsonify({'ok': False, 'error': 'Incorrect password.'}), 401
    session['user_id'] = user['id']
    return jsonify(payload(user))


@app.route('/api/logout', methods=['POST'])
def api_logout():
    session.pop('user_id', None)
    return jsonify({'ok': True})


@app.route('/api/me', methods=['GET'])
def api_me():
    user = current_user()
    if not user:
        return jsonify({'ok': False, 'error': 'Not logged in.'}), 401
    return jsonify(payload(user))


@app.route('/api/sync', methods=['POST', 'PUT'])
@login_required
def api_sync():
    d = request.get_json(silent=True) or {}
    user = current_user()
    save_data(user['id'], d.get('favorites', []), d.get('history', {}), d.get('settings', {}))
    return jsonify({'ok': True})


@app.route('/api/account', methods=['POST'])
@login_required
def api_delete_account():
    user = current_user()
    db = get_db()
    db.execute('DELETE FROM novels WHERE author_id = ?', (user['id'],))
    db.execute('DELETE FROM user_data WHERE user_id = ?', (user['id'],))
    db.execute('DELETE FROM users WHERE id = ?', (user['id'],))
    db.commit()
    session.pop('user_id', None)
    return jsonify({'ok': True})


# ---------------- Hooks used by frontend (re-export) ----------------
def slugify(text):
    s = (text or '').lower().strip()
    out = []
    for ch in s:
        if ch.isalnum():
            out.append(ch)
        elif ch in ' -_':
            out.append('-')
    slug = ''.join(out).strip('-').replace('--', '-')
    if not slug:
        slug = 'novel'
    return slug


def normalize_list(raw):
    if not isinstance(raw, list):
        return []
    return [x for x in [str(v).strip() for v in raw] if x]


def novel_json(n):
    chapters = get_db().execute(
        'SELECT number, title FROM chapters WHERE novel_id = ? ORDER BY number', (n['id'],)).fetchall()
    return {
        'id': n['id'], 'title': n['title'], 'jp': n['jp'],
        'genres': json.loads(n['genres'] or '[]'),
        'tags': json.loads(n['tags'] or '[]'),
        'desc': n['desc'], 'cover': n['cover'], 'status': n['status'],
        'views': n['views'], 'rating': n['rating'], 'tickets': n['tickets'],
        'author': get_db().execute('SELECT display FROM users WHERE id = ?', (n['author_id'],)).fetchone()['display'],
        'author_id': n['author_id'],
        'chapters': len(chapters),
        'chapterTitles': [{'number': c['number'], 'title': c['title']} for c in chapters],
        'created': n['created'], 'updated': n['updated'],
    }


# ---------------- Novel API ----------------
def _clean(row):
    n = dict(row)
    return {
        'id': n['id'], 'title': n['title'], 'jp': n['jp'],
        'genres': json.loads(n['genres'] or '[]'),
        'tags': json.loads(n['tags'] or '[]'),
        'desc': n['desc'], 'cover': n['cover'], 'status': n['status'],
        'views': n['views'], 'rating': n['rating'], 'tickets': n['tickets'],
        'author': _display_name(n['author_id']),
        'author_id': n['author_id'],
        'chapters': n_chapters(n['id']),
        'chapterTitles': n_chapter_titles(n['id']),
        'created': n['created'], 'updated': n['updated'],
    }


def n_chapters(nid):
    return get_db().execute('SELECT COUNT(*) c FROM chapters WHERE novel_id = ?', (nid,)).fetchone()['c'] or 0


def n_chapter_titles(nid):
    rows = get_db().execute('SELECT number, title FROM chapters WHERE novel_id = ? ORDER BY number', (nid,)).fetchall()
    return [{'number': r['number'], 'title': r['title']} for r in rows]


def _display_name(uid):
    row = get_db().execute('SELECT display FROM users WHERE id = ?', (uid,)).fetchone()
    return row['display'] if row else 'Unknown'


@app.route('/api/novels', methods=['GET'])
def api_novels_list():
    rows = get_db().execute(
        "SELECT * FROM novels WHERE status='published' ORDER BY updated DESC").fetchall()
    return jsonify({'ok': True, 'novels': [_clean(r) for r in rows]})


@app.route('/api/novels/<nid>', methods=['GET'])
def api_novel_detail(nid):
    n = get_db().execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone()
    if not n:
        return jsonify({'ok': False, 'error': 'Novel not found.'}), 404
    me = current_user()
    if n['status'] != 'published' and (not me or me['id'] != n['author_id']):
        return jsonify({'ok': False, 'error': 'Not found.'}), 404
    base = _clean(n)
    chs = get_db().execute(
        'SELECT number, title, body FROM chapters WHERE novel_id = ? ORDER BY number', (nid,)).fetchall()
    base['chapters'] = [{'number': c['number'], 'title': c['title'], 'body': c['body']} for c in chs]
    return jsonify({'ok': True, 'novel': base})


@app.route('/api/novels', methods=['POST'])
@login_required
def api_novel_create():
    d = request.get_json(silent=True) or {}
    title = (d.get('title') or '').strip()
    if not title:
        return jsonify({'ok': False, 'error': 'Title is required.'})
    user = current_user()
    nid = slugify(title)
    base = nid
    i, db = 1, get_db()
    while db.execute('SELECT 1 FROM novels WHERE id = ?', (nid,)).fetchone():
        nid = base + '-' + str(i)
        i += 1
    now = int(time.time())
    db.execute(
        'INSERT INTO novels (id, author_id, title, jp, genres, tags, desc, cover, status, created, updated) '
        'VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        (nid, user['id'], title, (d.get('jp') or '').strip(),
         json.dumps(normalize_list(d.get('genres'))), json.dumps(normalize_list(d.get('tags'))),
         (d.get('desc') or '').strip(), (d.get('cover') or '').strip(), d.get('status', 'draft'),
         now, now))
    db.commit()
    return jsonify({'ok': True, 'novel': _clean(dict(
        get_db().execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone()))}), 201


@app.route('/api/novels/<nid>', methods=['POST', 'PUT', 'DELETE'])
@login_required
def api_novel_modify(nid):
    user = current_user()
    db = get_db()
    n = db.execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone()
    if not n:
        return jsonify({'ok': False, 'error': 'Novel not found.'}), 404
    if n['author_id'] != user['id']:
        return jsonify({'ok': False, 'error': 'Not your novel.'}), 403
    if request.method == 'DELETE':
        db.execute('DELETE FROM chapters WHERE novel_id = ?', (nid,))
        db.execute('DELETE FROM novels WHERE id = ?', (nid,))
        db.commit()
        return jsonify({'ok': True})
    d = request.get_json(silent=True) or {}
    title = (d.get('title') or n['title']).strip() or n['title']
    db.execute(
        'UPDATE novels SET title=?, jp=?, genres=?, tags=?, desc=?, cover=?, status=?, updated=? WHERE id=?',
        (title, (d.get('jp', n['jp']) or '').strip(),
         json.dumps(normalize_list(d.get('genres', json.loads(n['genres'] or '[]')))),
         json.dumps(normalize_list(d.get('tags', json.loads(n['tags'] or '[]')))),
         (d.get('desc', n['desc']) or '').strip(), (d.get('cover', n['cover']) or '').strip(),
         (d.get('status', n['status']) or 'draft'), int(time.time()), nid))
    db.commit()
    return jsonify({'ok': True, 'novel': _clean(get_db().execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone())})


@app.route('/api/mynovels', methods=['GET'])
@login_required
def api_my_novels():
    rows = get_db().execute('SELECT * FROM novels WHERE author_id = ? ORDER BY updated DESC',
                            (current_user()['id'],)).fetchall()
    return jsonify({'ok': True, 'novels': [_clean(r) for r in rows]})


# ---------------- Chapter API ----------------
@app.route('/api/novels/<nid>/chapters', methods=['POST'])
@login_required
def api_chapter_add(nid):
    user = current_user()
    db = get_db()
    n = db.execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone()
    if not n:
        return jsonify({'ok': False, 'error': 'Novel not found.'}), 404
    if n['author_id'] != user['id']:
        return jsonify({'ok': False, 'error': 'Not your novel.'}), 403
    d = request.get_json(silent=True) or {}
    num = (db.execute('SELECT COALESCE(MAX(number),0) m FROM chapters WHERE novel_id = ?', (nid,)).fetchone()['m'] or 0) + 1
    db.execute('INSERT INTO chapters (novel_id, number, title, body, created) VALUES (?,?,?,?,?)',
               (nid, num, (d.get('title') or 'Chapter %d' % num).strip(), (d.get('body') or ''), int(time.time())))
    db.execute('UPDATE novels SET updated=? WHERE id=?', (int(time.time()), nid))
    db.commit()
    return jsonify({'ok': True, 'chapter': {'number': num, 'title': (d.get('title') or 'Chapter %d' % num).strip()}}), 201


@app.route('/api/novels/<nid>/chapters/<int:num>', methods=['POST', 'PUT', 'DELETE'])
@login_required
def api_chapter_modify(nid, num):
    user = current_user()
    db = get_db()
    n = db.execute('SELECT * FROM novels WHERE id = ?', (nid,)).fetchone()
    if not n:
        return jsonify({'ok': False, 'error': 'Novel not found.'}), 404
    if n['author_id'] != user['id']:
        return jsonify({'ok': False, 'error': 'Not your novel.'}), 403
    c = db.execute('SELECT * FROM chapters WHERE novel_id = ? AND number = ?', (nid, num)).fetchone()
    if not c:
        return jsonify({'ok': False, 'error': 'Chapter not found.'}), 404
    if request.method == 'DELETE':
        db.execute('DELETE FROM chapters WHERE novel_id = ? AND number = ?', (nid, num))
        db.commit()
        return jsonify({'ok': True})
    d = request.get_json(silent=True) or {}
    db.execute('UPDATE chapters SET title=?, body=? WHERE novel_id=? AND number=?',
               ((d.get('title', c['title']) or '').strip(), (d.get('body', c['body']) or ''), nid, num))
    db.execute('UPDATE novels SET updated=? WHERE id=?', (int(time.time()), nid))
    db.commit()
    return jsonify({'ok': True, 'chapter': {'number': num, 'title': (d.get('title', c['title']) or '').strip()}})


# ---------------- Static ----------------
ALLOWED_UPLOAD = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'}


@app.route('/api/upload', methods=['POST'])
@login_required
def api_upload():
    f = request.files.get('image')
    if not f or not f.filename:
        return jsonify({'ok': False, 'error': 'No file selected.'}), 400
    ext = (secure_filename(f.filename).rsplit('.', 1)[-1] or '').lower() if '.' in secure_filename(f.filename) else ''
    if ext not in ALLOWED_UPLOAD:
        return jsonify({'ok': False, 'error': 'Images only (png/jpg/gif/webp/svg).'}), 400
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    name = secrets.token_hex(8) + '.' + ext
    f.save(os.path.join(UPLOAD_DIR, name))
    return jsonify({'ok': True, 'url': '/uploads/' + name})


@app.route('/')
def index():
    return send_from_directory(BASE_DIR, 'index.html')


@app.route('/<path:path>')
def static_files(path):
    return send_from_directory(BASE_DIR, path)


if __name__ == '__main__':
    init_db()
    app.run(host='127.0.0.1', port=8000, debug=False)