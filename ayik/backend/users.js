const path = require('path');
const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcrypt'); //hash için
const bodyParser = require('body-parser');
const crypto = require('crypto'); // token üretimi için
const app = express();
const port = 3002;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend'))); // HTML/CSS dosyalarını sunmak için

// Veritabanı Bağlantısı
const db = mysql.createConnection({
    host: 'localhost',
    user: 'ayikdb',      
    password: 'ayikdb1234567890',
    database: 'ayik',
    charset: 'utf8mb4'
});

db.connect(err => {
    if (err) throw err;
    console.log('MySQL Bağlantısı Başarılı.');
});

// Yardımcı Fonksiyon: Basit Token Üretici
const generateToken = () => {
    return crypto.randomBytes(32).toString('hex');
};

// --- KAYIT OL (REGISTER) ---
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    // Validasyon
    if (!username || username.length < 3 || username.length > 17) {
        return res.status(400).json({ ok: false, message: 'Kullanıcı adı en az 3, en fazla 17 karakter olmalı.' });
    }
    if (!password || password.length < 6 || password.length > 17) {
        return res.status(400).json({ ok: false, message: 'Parola en az 6, en fazla 17 karakter olmalı.' });
    }

    try {
        // hash
        const hashedPassword = await bcrypt.hash(password, 10);

        const sql = `INSERT INTO users (name, password, IP, createDate, lastOnlineDate) VALUES (?, ?, ?, NOW(), NOW())`;
        
        db.query(sql, [username, hashedPassword, clientIp], (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    return res.status(400).json({ ok: false, message: 'Bu kullanıcı adı zaten alınmış.' });
                }
                console.error(err);
                return res.status(500).json({ ok: false, message: 'Veritabanı hatası.' });
            }
            res.json({ ok: true, message: 'Kayıt başarılı.' });
        });
    } catch (error) {
        res.status(500).json({ ok: false, message: 'Sunucu hatası.' });
    }
});

// --- GİRİŞ YAP (LOGIN) ---
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    const sql = `SELECT * FROM users WHERE name = ?`;
    db.query(sql, [username], async (err, results) => {
        if (err) return res.status(500).json({ ok: false, message: 'Veritabanı hatası.' });
        
        if (results.length === 0) {
            return res.status(401).json({ ok: false, message: 'Kullanıcı bulunamadı.' });
        }

        const user = results[0];

        // Şifre Doğrulama
        const match = await bcrypt.compare(password, user.password);
        if (!match) {
            return res.status(401).json({ ok: false, message: 'Hatalı parola.' });
        }

        // Token oluştur ve güncelle
        const token = generateToken();
        const updateSql = `UPDATE users SET lastOnlineDate = NOW(), token = ? WHERE id = ?`;
        
        db.query(updateSql, [token, user.id], (uErr) => {
            if (uErr) console.error('Token update hatası', uErr);
            
            // İstemciye token ve kullanıcı adını dön
            res.json({ 
                ok: true, 
                token: token,
                username: user.name
            });
        });
    });
});

// --- PROFİL BİLGİSİ GETİR ---
app.post('/api/profile', (req, res) => {
    const { username, token } = req.body;
    
    // Güvenlik: Token ve Username eşleşiyor mu?
    const sql = `SELECT createDate, lastOnlineDate FROM users WHERE name = ? AND token = ?`;
    
    db.query(sql, [username, token], (err, results) => {
        if (err || results.length === 0) {
            return res.status(401).json({ ok: false, message: 'Yetkisiz erişim.' });
        }
        res.json({ ok: true, data: results[0] });
    });
});

// --- HESAP SİL ---
app.post('/api/delete', (req, res) => {
    const { username, token } = req.body;

    const sql = `DELETE FROM users WHERE name = ? AND token = ?`;
    
    db.query(sql, [username, token], (err, result) => {
        if (err) return res.status(500).json({ ok: false, message: 'Silme hatası.' });
        
        if (result.affectedRows > 0) {
            res.json({ ok: true, message: 'Hesap kalıcı olarak silindi.' });
        } else {
            res.status(401).json({ ok: false, message: 'Silinemedi, yetki hatası.' });
        }
    });
});

// --- KULLANICI ADI GÜNCELLE ---
app.post('/api/update-username', (req, res) => {
    const { currentUsername, newUsername, token } = req.body;

    // 1. Basit Validasyon
    if (!newUsername || newUsername.length < 3 || newUsername.length > 17) {
        return res.status(400).json({ ok: false, message: 'Yeni isim 3-17 karakter olmalı.' });
    }

    // 2. Önce bu isteği yapan kişi gerçekten o kişi mi?
    const authSql = `SELECT id FROM users WHERE name = ? AND token = ?`;
    db.query(authSql, [currentUsername, token], (err, results) => {
        if (err || results.length === 0) {
            return res.status(401).json({ ok: false, message: 'Yetkisiz işlem veya hatalı oturum.' });
        }

        const userId = results[0].id;

        // 3. Güncelleme İşlemi
        const updateSql = `UPDATE users SET name = ? WHERE id = ?`;
        db.query(updateSql, [newUsername, userId], (uErr) => {
            if (uErr) {
                // Eğer isim başkası tarafından alınmışsa MySQL hata verir
                if (uErr.code === 'ER_DUP_ENTRY') {
                    return res.status(400).json({ ok: false, message: 'Bu kullanıcı adı zaten alınmış.' });
                }
                return res.status(500).json({ ok: false, message: 'Veritabanı hatası.' });
            }
            
            // Başarılı
            res.json({ ok: true, message: 'Kullanıcı adı başarıyla değiştirildi.' });
        });
    });
});

app.listen(port, () => {
    console.log(`Chat Sunucusu http://localhost:${port} adresinde çalışıyor`);
});