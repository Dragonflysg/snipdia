import json
import os
import uuid
from datetime import datetime
from flask import Flask, jsonify, request, render_template

app = Flask(__name__)

DATA_FILE = os.path.join(os.path.dirname(__file__), 'data', 'snippets.json')


def read_data():
    with open(DATA_FILE, 'r', encoding='utf-8') as f:
        return json.load(f)


def write_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


@app.route('/')
def index():
    return render_template('index.html')


# --- Topics ---

@app.route('/api/topics', methods=['GET'])
def get_topics():
    data = read_data()
    return jsonify(data['topics'])


@app.route('/api/topics', methods=['POST'])
def add_topic():
    body = request.get_json()
    name = (body.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    data = read_data()
    if name in data['topics']:
        return jsonify({'error': 'Topic already exists'}), 409
    data['topics'].append(name)
    write_data(data)
    return jsonify({'name': name}), 201


@app.route('/api/topics/<path:name>', methods=['DELETE'])
def delete_topic(name):
    data = read_data()
    if name not in data['topics']:
        return jsonify({'error': 'Topic not found'}), 404
    data['topics'] = [t for t in data['topics'] if t != name]
    data['snippets'] = [s for s in data['snippets'] if name not in s['tags']]
    write_data(data)
    return jsonify({'deleted': name})


# --- Snippets ---

@app.route('/api/snippets', methods=['GET'])
def get_snippets():
    topic = request.args.get('topic', '').strip()
    data = read_data()
    snippets = data['snippets']
    if topic:
        snippets = [s for s in snippets if topic in s['tags']]
    return jsonify(snippets)


@app.route('/api/snippets', methods=['POST'])
def create_snippet():
    body = request.get_json()
    title = (body.get('title') or '').strip()
    content = (body.get('content') or '').strip()
    tags = body.get('tags') or []
    if not title:
        return jsonify({'error': 'Title is required'}), 400
    snippet = {
        'id': str(uuid.uuid4()),
        'title': title[:50],
        'content': content,
        'tags': tags,
        'created_at': datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%S')
    }
    data = read_data()
    data['snippets'].append(snippet)
    write_data(data)
    return jsonify(snippet), 201


@app.route('/api/snippets/<snippet_id>', methods=['PUT'])
def update_snippet(snippet_id):
    body = request.get_json()
    data = read_data()
    for i, s in enumerate(data['snippets']):
        if s['id'] == snippet_id:
            if 'title' in body:
                data['snippets'][i]['title'] = (body['title'] or '').strip()[:50]
            if 'content' in body:
                data['snippets'][i]['content'] = body['content'] or ''
            if 'tags' in body:
                data['snippets'][i]['tags'] = body['tags'] or []
            write_data(data)
            return jsonify(data['snippets'][i])
    return jsonify({'error': 'Snippet not found'}), 404


@app.route('/api/snippets/<snippet_id>', methods=['DELETE'])
def delete_snippet(snippet_id):
    data = read_data()
    original_len = len(data['snippets'])
    data['snippets'] = [s for s in data['snippets'] if s['id'] != snippet_id]
    if len(data['snippets']) == original_len:
        return jsonify({'error': 'Snippet not found'}), 404
    write_data(data)
    return jsonify({'deleted': snippet_id})


# --- Search ---

@app.route('/api/search', methods=['GET'])
def search_snippets():
    q = request.args.get('q', '').strip().lower()
    if not q:
        data = read_data()
        return jsonify(data['snippets'])
    data = read_data()
    results = [
        s for s in data['snippets']
        if q in s['title'].lower()
        or q in s['content'].lower()
        or any(q in t.lower() for t in s['tags'])
    ]
    return jsonify(results)


if __name__ == '__main__':
    app.run(debug=True)
