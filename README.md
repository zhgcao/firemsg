# 🔥 FireMsg - 阅后即焚消息服务

一个安全的消息传递服务，消息在阅读后自动销毁，或24小时后自动过期。

## 功能特点

- ✅ 阅后即焚：消息只能查看一次，查看后自动删除
- ✅ 端到端加密：使用AES-256-GCM加密，密钥通过URL参数传递，服务器无法解密消息内容
- ✅ 自动过期：消息24小时后自动过期
- ✅ 响应式设计：完美支持手机和电脑访问
- ✅ Docker部署：一键部署，简单方便

## 快速开始

### 使用 Docker Compose（推荐）

```bash
# 构建并启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

### 使用 Docker

```bash
# 构建镜像
docker build -t firemsg .

# 运行容器
docker run -d -p 5000:5000 --name firemsg firemsg
```

### 本地开发

```bash
# 安装依赖
pip install -r requirements.txt

# 运行应用
python app.py
```

访问 http://localhost:5000 即可使用。

## 使用方法

1. **发送消息**：
   - 在"发送消息"标签页输入消息内容
   - 点击"生成链接"按钮
   - 复制链接分享给接收方

2. **接收消息**：
   - 在"接收消息"标签页输入消息ID或完整链接
   - 点击"查看消息"按钮
   - 消息显示后会自动销毁，无法再次查看

## 技术栈

- **后端**：Python Flask
- **前端**：HTML5, CSS3, JavaScript, Web Crypto API
- **加密**：AES-256-GCM（浏览器端加密/解密）
- **部署**：Docker, Docker Compose

## 安全特性

- **端到端加密**：消息在浏览器端使用AES-256-GCM加密，只有拥有密钥的用户才能解密
- **密钥分离**：加密密钥通过URL参数传递，服务器只存储加密后的数据，无法查看原始内容
- **一次性查看**：消息查看后立即从服务器删除，无法再次访问

## Nginx反向代理配置

如果通过Nginx反向代理部署在子路径下（如 `/firemsg/`），需要正确配置nginx和Flask应用。

### 方法1：使用环境变量（推荐）

**docker-compose.yml配置：**
```yaml
environment:
  - PORT=5000
  - APPLICATION_ROOT=/firemsg
```

**Nginx配置：**
```nginx
location /firemsg/ {
    proxy_pass http://127.0.0.1:5000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Script-Name /firemsg;
    proxy_redirect off;
}
```

**重要提示：**
- `proxy_pass` 末尾必须有 `/`，这样 `/firemsg/` 会被正确转发到 `/`
- `X-Script-Name` 头告诉Flask应用部署在哪个子路径下
- 环境变量 `APPLICATION_ROOT` 必须与nginx的location路径一致（都是 `/firemsg`）

### 方法2：仅使用请求头

如果不想使用环境变量，可以只依赖nginx的请求头：

**Nginx配置：**
```nginx
location /firemsg/ {
    proxy_pass http://127.0.0.1:5000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Script-Name /firemsg;
    proxy_redirect off;
}
```

### 故障排查

如果样式和脚本文件无法加载：

1. **检查浏览器控制台**：查看静态文件的请求路径是否正确
   - 应该类似：`http://your-domain/firemsg/static/style.css`
   - 如果显示 `http://your-domain/static/style.css`，说明路径配置有问题

2. **检查nginx日志**：查看请求是否正确转发
   ```bash
   tail -f /var/log/nginx/error.log
   ```

3. **验证环境变量**：在容器内检查环境变量是否正确设置
   ```bash
   docker exec firemsg env | grep APPLICATION_ROOT
   ```

4. **测试直接访问**：确认Flask应用本身正常
   ```bash
   curl http://127.0.0.1:5000/
   ```

5. **检查nginx配置语法**：
   ```bash
   nginx -t
   ```

## 注意事项

- 消息存储在内存中，服务重启后所有消息会丢失
- 消息在阅读后立即删除，请确保已阅读完毕
- 消息24小时后自动过期，请及时查看
- **重要**：请妥善保管分享链接，链接中包含解密密钥，丢失链接将无法查看消息
- 需要现代浏览器支持（Chrome、Firefox、Safari、Edge等），使用CryptoJS库进行加密

## 许可证

MIT License

