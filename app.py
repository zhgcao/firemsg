from flask import Flask, render_template, request, jsonify, url_for
import secrets
import time
import base64
from datetime import datetime, timedelta
import threading
import os

app = Flask(__name__)

# 支持子路径部署（从环境变量读取）
application_root = os.environ.get('APPLICATION_ROOT', '')
if application_root:
    app.config['APPLICATION_ROOT'] = application_root

# 添加模板全局变量，确保模板可以访问基础路径
@app.context_processor
def inject_base_path():
    """注入基础路径到模板上下文"""
    base_path = application_root or request.environ.get('SCRIPT_NAME', '')
    # 确保路径格式正确
    if base_path and not base_path.startswith('/'):
        base_path = '/' + base_path
    if base_path.endswith('/') and base_path != '/':
        base_path = base_path.rstrip('/')
    return {'base_path': base_path}

# 添加请求上下文处理器，确保script_root正确
@app.before_request
def set_script_root():
    """设置script_root，优先从环境变量，其次从请求头"""
    if application_root:
        # 如果设置了环境变量，使用环境变量
        request.environ['SCRIPT_NAME'] = application_root
    elif 'X-Script-Name' in request.headers:
        # 否则从nginx传递的请求头获取
        request.environ['SCRIPT_NAME'] = request.headers['X-Script-Name']
    
    # 确保SCRIPT_NAME以/开头但不以/结尾（除非是根路径）
    if 'SCRIPT_NAME' in request.environ:
        script_name = request.environ['SCRIPT_NAME']
        if script_name and not script_name.startswith('/'):
            request.environ['SCRIPT_NAME'] = '/' + script_name
        if script_name.endswith('/') and script_name != '/':
            request.environ['SCRIPT_NAME'] = script_name.rstrip('/')

# 存储消息的字典，格式: {message_id: {'content': str, 'read': bool, 'expires_at': datetime}}
messages = {}
# 清理线程锁
cleanup_lock = threading.Lock()

# 消息过期时间（秒）
MESSAGE_EXPIRE_SECONDS = 86400  # 24小时

def cleanup_expired_messages():
    """定期清理过期消息"""
    while True:
        time.sleep(60)  # 每分钟检查一次
        current_time = datetime.now()
        with cleanup_lock:
            expired_ids = [
                msg_id for msg_id, msg_data in messages.items()
                if current_time > msg_data['expires_at']
            ]
            for msg_id in expired_ids:
                del messages[msg_id]

# 启动清理线程
cleanup_thread = threading.Thread(target=cleanup_expired_messages, daemon=True)
cleanup_thread.start()

@app.route('/')
def index():
    """主页"""
    return render_template('index.html')

@app.route('/debug/path')
def debug_path():
    """调试路由：查看路径配置"""
    return jsonify({
        'application_root': application_root,
        'script_root': request.script_root,
        'script_name_env': request.environ.get('SCRIPT_NAME', 'NOT SET'),
        'path': request.path,
        'url': request.url,
        'base_url': request.base_url,
        'static_url_manual': f"{request.script_root or ''}/static/style.css",
        'static_url_url_for': url_for('static', filename='style.css', _external=True),
        'headers': {k: v for k, v in request.headers if k.startswith('X-')}
    })

@app.route('/api/create', methods=['POST'])
def create_message():
    """创建新消息（接收加密后的内容）"""
    try:
        data = request.get_json()
        encrypted_content = data.get('encrypted_content', '').strip()
        
        if not encrypted_content:
            return jsonify({'error': '加密内容不能为空'}), 400
        
        # 生成唯一ID（12个字符，URL-safe Base64）
        # 生成9字节随机数据，Base64编码后正好12个字符
        random_bytes = secrets.token_bytes(9)
        message_id = base64.urlsafe_b64encode(random_bytes).decode('ascii')[:12]
        
        # 存储加密后的消息（服务器不存储密钥，无法解密）
        with cleanup_lock:
            messages[message_id] = {
                'encrypted_content': encrypted_content,
                'read': False,
                'expires_at': datetime.now() + timedelta(seconds=MESSAGE_EXPIRE_SECONDS),
                'created_at': datetime.now()
            }
        
        return jsonify({
            'message_id': message_id,
            'expires_in': MESSAGE_EXPIRE_SECONDS
        }), 201
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/read/<message_id>', methods=['GET'])
def read_message(message_id):
    """读取消息（阅后即焚，返回加密后的内容，由前端解密）"""
    try:
        with cleanup_lock:
            if message_id not in messages:
                return jsonify({'error': '消息不存在或已过期'}), 404
            
            msg_data = messages[message_id]
            
            # 检查是否过期
            if datetime.now() > msg_data['expires_at']:
                del messages[message_id]
                return jsonify({'error': '消息已过期'}), 404
            
            # 获取加密后的消息内容（服务器不解密）
            encrypted_content = msg_data.get('encrypted_content', '')
            
            # 标记为已读并立即删除
            del messages[message_id]
        
        return jsonify({
            'encrypted_content': encrypted_content,
            'read': True
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/check/<message_id>', methods=['GET'])
def check_message(message_id):
    """检查消息是否存在（不删除）"""
    try:
        with cleanup_lock:
            if message_id not in messages:
                return jsonify({'exists': False}), 200
            
            msg_data = messages[message_id]
            
            # 检查是否过期
            if datetime.now() > msg_data['expires_at']:
                del messages[message_id]
                return jsonify({'exists': False}), 200
            
            # 计算剩余时间
            remaining = (msg_data['expires_at'] - datetime.now()).total_seconds()
            
            return jsonify({
                'exists': True,
                'read': msg_data['read'],
                'remaining_seconds': int(remaining)
            }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)

