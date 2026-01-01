// 标签页切换
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        
        // 更新按钮状态
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // 更新内容显示
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(`${tab}-tab`).classList.add('active');
        
        // 清除之前的内容
        if (tab === 'send') {
            document.getElementById('message-input').value = '';
            document.getElementById('char-count').textContent = '0';
            document.getElementById('result-card').classList.add('hidden');
        } else {
            document.getElementById('message-id-input').value = '';
            document.getElementById('message-display').classList.add('hidden');
            document.getElementById('error-display').classList.add('hidden');
        }
    });
});

// 字符计数
const messageInput = document.getElementById('message-input');
const charCount = document.getElementById('char-count');

messageInput.addEventListener('input', () => {
    charCount.textContent = messageInput.value.length;
});

// 创建消息（带加密）
const createBtn = document.getElementById('create-btn');
createBtn.addEventListener('click', async () => {
    const content = messageInput.value.trim();
    
    if (!content) {
        alert('请输入消息内容');
        return;
    }
    
    // 检查CryptoJS是否已加载
    if (!isCryptoSupported()) {
        alert('加密库加载失败，请刷新页面重试');
        return;
    }
    
    createBtn.disabled = true;
    createBtn.innerHTML = '<span class="loading"></span>加密中...';
    
    try {
        // 生成加密密钥
        const keyBase64 = generateKey();
        
        // 加密消息
        const encryptedContent = encryptMessage(content, keyBase64);
        
        createBtn.innerHTML = '<span class="loading"></span>上传中...';
        
        // 发送加密后的消息到服务器
        const basePath = window.APP_BASE_PATH || '';
        const response = await fetch(`${basePath}/api/create`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ encrypted_content: encryptedContent })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            // 生成完整链接，密钥作为URL参数（包含子路径）
            const baseUrl = window.location.origin + basePath;
            const fullUrl = `${baseUrl}/#${data.message_id}?key=${encodeURIComponent(keyBase64)}`;
            document.getElementById('message-link').value = fullUrl;
            
            // 显示结果
            document.getElementById('result-card').classList.remove('hidden');
            document.getElementById('result-card').scrollIntoView({ behavior: 'smooth' });
        } else {
            alert('创建失败: ' + (data.error || '未知错误'));
        }
    } catch (error) {
        console.error('处理错误:', error);
        // 区分不同类型的错误
        if (error.message && error.message.includes('加密')) {
            alert('加密失败: ' + error.message);
        } else if (error.message && error.message.includes('网络')) {
            alert('网络错误: ' + error.message);
        } else {
            alert('操作失败: ' + (error.message || '未知错误'));
        }
    } finally {
        createBtn.disabled = false;
        createBtn.textContent = '生成链接';
    }
});

// 复制链接
const copyBtn = document.getElementById('copy-btn');
copyBtn.addEventListener('click', () => {
    const linkInput = document.getElementById('message-link');
    linkInput.select();
    linkInput.setSelectionRange(0, 99999); // 移动端兼容
    
    try {
        document.execCommand('copy');
        copyBtn.textContent = '已复制！';
        setTimeout(() => {
            copyBtn.textContent = '复制链接';
        }, 2000);
    } catch (err) {
        // 使用现代 Clipboard API
        navigator.clipboard.writeText(linkInput.value).then(() => {
            copyBtn.textContent = '已复制！';
            setTimeout(() => {
                copyBtn.textContent = '复制链接';
            }, 2000);
        }).catch(() => {
            alert('复制失败，请手动复制');
        });
    }
});

// 读取消息（带解密）
const readBtn = document.getElementById('read-btn');
const messageIdInput = document.getElementById('message-id-input');

readBtn.addEventListener('click', async () => {
    let messageId = messageIdInput.value.trim();
    let keyBase64 = null;
    
    // 解析URL，提取消息ID和密钥
    if (messageId.includes('#')) {
        const hashPart = messageId.split('#')[1];
        if (hashPart.includes('?')) {
            const [id, query] = hashPart.split('?');
            messageId = id;
            const params = new URLSearchParams(query);
            keyBase64 = params.get('key');
        } else {
            messageId = hashPart;
        }
    } else if (messageId.includes('?')) {
        // 处理完整URL的情况
        try {
            const url = new URL(messageId);
            const hash = url.hash.substring(1);
            if (hash.includes('?')) {
                const [id, query] = hash.split('?');
                messageId = id;
                const params = new URLSearchParams(query);
                keyBase64 = params.get('key');
            } else {
                messageId = hash;
                keyBase64 = url.searchParams.get('key');
            }
        } catch (e) {
            // 如果不是有效URL，尝试手动解析
            const parts = messageId.split('?');
            messageId = parts[0];
            if (parts[1]) {
                const params = new URLSearchParams(parts[1]);
                keyBase64 = params.get('key');
            }
        }
    } else if (messageId.includes('/')) {
        const parts = messageId.split('/');
        messageId = parts[parts.length - 1];
    }
    
    if (!messageId) {
        alert('请输入消息ID或完整链接');
        return;
    }
    
    if (!keyBase64) {
        alert('链接中缺少解密密钥，请使用完整的分享链接');
        return;
    }
    
    // 检查CryptoJS是否已加载
    if (!isCryptoSupported()) {
        alert('加密库加载失败，请刷新页面重试');
        return;
    }
    
    readBtn.disabled = true;
    readBtn.innerHTML = '<span class="loading"></span>加载中...';
    
    // 隐藏之前的显示
    document.getElementById('message-display').classList.add('hidden');
    document.getElementById('error-display').classList.add('hidden');
    
    try {
        // 从服务器获取加密的消息
        const basePath = window.APP_BASE_PATH || '';
        const response = await fetch(`${basePath}/api/read/${messageId}`);
        const data = await response.json();
        
        if (response.ok) {
            readBtn.innerHTML = '<span class="loading"></span>解密中...';
            
            try {
                // 解密消息（同步函数，不需要await）
                const decryptedContent = decryptMessage(data.encrypted_content, keyBase64);
                
                // 显示消息
                document.getElementById('message-content').textContent = decryptedContent;
                document.getElementById('message-display').classList.remove('hidden');
                document.getElementById('message-display').scrollIntoView({ behavior: 'smooth' });
                
                // 清空输入框
                messageIdInput.value = '';
            } catch (decryptError) {
                console.error('解密错误:', decryptError);
                document.getElementById('error-message').textContent = '解密失败: ' + (decryptError.message || '密钥可能不正确或消息已损坏');
                document.getElementById('error-display').classList.remove('hidden');
            }
        } else {
            // 显示错误
            document.getElementById('error-message').textContent = data.error || '消息不存在或已过期';
            document.getElementById('error-display').classList.remove('hidden');
        }
    } catch (error) {
        console.error('网络错误:', error);
        document.getElementById('error-message').textContent = '网络错误: ' + error.message;
        document.getElementById('error-display').classList.remove('hidden');
    } finally {
        readBtn.disabled = false;
        readBtn.textContent = '查看消息';
    }
});

// 支持回车键
messageIdInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        readBtn.click();
    }
});

messageInput.addEventListener('keypress', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
        createBtn.click();
    }
});

// 检查URL中的消息ID和密钥（从链接打开时自动读取）
window.addEventListener('DOMContentLoaded', () => {
    const hash = window.location.hash.substring(1);
    if (hash) {
        // 切换到接收标签
        document.querySelector('[data-tab="receive"]').click();
        
        // 解析hash，提取消息ID和密钥
        const basePath = window.APP_BASE_PATH || '';
        const baseUrl = window.location.origin + basePath;
        let fullLink = hash;
        if (hash.includes('?')) {
            // 已经有密钥参数
            fullLink = `${baseUrl}/#${hash}`;
        } else {
            // 检查URL参数中是否有密钥
            const urlParams = new URLSearchParams(window.location.search);
            const key = urlParams.get('key');
            if (key) {
                fullLink = `${baseUrl}/#${hash}?key=${encodeURIComponent(key)}`;
            }
        }
        
        // 设置完整链接
        messageIdInput.value = fullLink;
        // 自动读取
        setTimeout(() => {
            readBtn.click();
        }, 500);
    }
});

