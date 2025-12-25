const express = require('express');
const mysql = require('mysql');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const port = 3004;

// Nginx üzerinden gelen istekler için CORS izni
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Yüklenen PDF dosyalarını dışarıya aç (Nginx statik dosya olarak da sunabilir ama backend üzerinden erişim garanti olur)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Veritabanı Bağlantısı 
const db = mysql.createConnection({
    host: 'localhost',
    user: 'ayikdb',
    password: 'ayikdb1234567890',
    database: 'ayik',
    charset: 'utf8mb4'
});

db.connect((err) => {
    if (err) {
        console.error('Veritabanı bağlantı hatası:', err);
        return;
    }
    console.log('MariaDB bağlantısı başarılı.');
});

// --- API Endpointleri ---

// 1. Sınıfları Getir
app.get('/api/siniflar', (req, res) => {
    const sql = "SELECT DISTINCT sinif FROM notlar ORDER BY sinif ASC";
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// 2. Dersleri Getir (Seçilen Sınıfa Göre)
app.get('/api/dersler/:sinif', (req, res) => {
    const sql = "SELECT DISTINCT ders FROM notlar WHERE sinif = ? ORDER BY ders ASC";
    db.query(sql, [req.params.sinif], (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// 3. Konuları Getir (Seçilen Sınıf ve Derse Göre)
app.get('/api/konular/:sinif/:ders', (req, res) => {
    const sql = "SELECT id, konu, dosya_yolu FROM notlar WHERE sinif = ? AND ders = ? ORDER BY konu ASC";
    db.query(sql, [req.params.sinif, req.params.ders], (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results);
    });
});

// --- Dosya Yükleme Ayarları ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        // Türkçe karakter sorununu önlemek için timestamp ekliyoruz
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Dosya Yükleme İşlemi
app.post('/api/yukle', upload.single('pdfDosya'), (req, res) => {
    const { sinif, ders, konu } = req.body;
    // Dosya yolunu veritabanına kaydederken /uploads/ prefixiyle kaydediyoruz
    const dosyaYolu = req.file ? '/uploads/' + req.file.filename : null;

    if (!sinif || !ders || !konu || !dosyaYolu) {
        return res.status(400).send('Eksik bilgi veya dosya.');
    }

    const sql = "INSERT INTO notlar (sinif, ders, konu, dosya_yolu) VALUES (?, ?, ?, ?)";
    db.query(sql, [sinif, ders, konu, dosyaYolu], (err, result) => {
        if (err) return res.status(500).send(err);
        res.send('Ders notu başarıyla yüklendi.');
    });
});

app.listen(port, () => {
    console.log(`Sunucu ${port} portunda çalışıyor.`);
});