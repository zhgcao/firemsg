/**
 * 加密工具函数 - 使用 CryptoJS 进行 AES 加密
 * 兼容性更好，支持HTTP环境
 */

// 生成随机密钥（12个字符，使用URL-safe Base64字符集）
function generateKey() {
    // 生成9字节随机数据，Base64编码后正好12个字符
    const randomBytes = CryptoJS.lib.WordArray.random(9);
    // 使用Base64编码，然后替换URL不安全的字符，最后取前12个字符
    let key = randomBytes.toString(CryptoJS.enc.Base64)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '')
        .substring(0, 12);
    // 如果不足12个字符，补充随机字符
    while (key.length < 12) {
        const extra = CryptoJS.lib.WordArray.random(1).toString(CryptoJS.enc.Base64)
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=/g, '');
        key += extra.substring(0, 12 - key.length);
    }
    return key.substring(0, 12);
}

// 从短密钥派生实际加密密钥（使用PBKDF2）
function deriveKey(shortKey) {
    // 使用PBKDF2从短密钥派生256位密钥
    const salt = CryptoJS.enc.Utf8.parse('firemsg_salt'); // 固定盐值
    return CryptoJS.PBKDF2(shortKey, salt, {
        keySize: 256/32,  // 256位 = 8个word
        iterations: 1000
    });
}

// 加密消息
function encryptMessage(message, shortKey) {
    try {
        // 从短密钥派生实际加密密钥
        const key = deriveKey(shortKey);
        
        // 生成随机IV
        const iv = CryptoJS.lib.WordArray.random(16);
        
        // 使用AES加密
        const encrypted = CryptoJS.AES.encrypt(message, key, {
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        
        // 将IV和加密数据组合：IV + 加密数据
        const combined = iv.concat(encrypted.ciphertext);
        
        // 转换为Base64字符串
        return combined.toString(CryptoJS.enc.Base64);
    } catch (error) {
        throw new Error('加密失败: ' + error.message);
    }
}

// 解密消息
function decryptMessage(encryptedData, shortKey) {
    try {
        // 从短密钥派生实际加密密钥
        const key = deriveKey(shortKey);
        
        // 从Base64解码
        const combined = CryptoJS.enc.Base64.parse(encryptedData);
        
        // 提取IV（前16字节）和加密数据
        const iv = CryptoJS.lib.WordArray.create(combined.words.slice(0, 4));
        const ciphertext = CryptoJS.lib.WordArray.create(combined.words.slice(4));
        
        // 创建加密对象
        const encrypted = CryptoJS.lib.CipherParams.create({
            ciphertext: ciphertext
        });
        
        // 解密
        const decrypted = CryptoJS.AES.decrypt(encrypted, key, {
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        
        // 转换为文本
        return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (error) {
        throw new Error('解密失败: ' + error.message);
    }
}

// 检查CryptoJS是否已加载
function isCryptoSupported() {
    return typeof CryptoJS !== 'undefined' && 
           typeof CryptoJS.AES !== 'undefined';
}

