const API_URL = '/api';

const sinifDiv = document.getElementById('sinif-listesi');
const dersDiv = document.getElementById('ders-listesi');
const konuDiv = document.getElementById('konu-listesi');
const pdfContainer = document.getElementById('pdf-container');
const pdfViewer = document.getElementById('pdf-viewer');
const welcomeMsg = document.getElementById('welcome-message');
const pdfBaslik = document.getElementById('pdf-baslik');

let currentSinif = null;
let currentDers = null;

// Sayfa yüklendiğinde Sınıfları Çek
document.addEventListener('DOMContentLoaded', () => {
    fetchData('/siniflar', (data) => {
        renderList(sinifDiv, data, 'sinif', onSinifClick);
    });
});

// Yardımcı Fetch Fonksiyonu
function fetchData(endpoint, callback) {
    fetch(`${API_URL}${endpoint}`)
        .then(res => res.json())
        .then(data => callback(data))
        .catch(err => console.error('Hata:', err));
}

// Liste Oluşturucu
function renderList(container, data, textKey, clickHandler) {
    container.innerHTML = '';
    if (data.length === 0) {
        container.innerHTML = '<div class="placeholder">Veri bulunamadı.</div>';
        return;
    }
    
    data.forEach(item => {
        const div = document.createElement('div');
        div.className = 'list-item';
        div.textContent = item[textKey];
        div.onclick = () => {
            // Aktif sınıf görselleştirmesi
            Array.from(container.children).forEach(c => c.classList.remove('active'));
            div.classList.add('active');
            clickHandler(item);
        };
        container.appendChild(div);
    });
}

// Sınıf Tıklama Olayı
function onSinifClick(item) {
    currentSinif = item.sinif;
    // Ders listesini temizle ve yükle
    dersDiv.innerHTML = '<div class="placeholder">Yükleniyor...</div>';
    konuDiv.innerHTML = '<div class="placeholder">Ders seçiniz.</div>';
    
    fetchData(`/dersler/${currentSinif}`, (data) => {
        renderList(dersDiv, data, 'ders', onDersClick);
    });
}

// Ders Tıklama Olayı
function onDersClick(item) {
    currentDers = item.ders;
    // Konu listesini temizle ve yükle
    konuDiv.innerHTML = '<div class="placeholder">Yükleniyor...</div>';
    
    fetchData(`/konular/${currentSinif}/${currentDers}`, (data) => {
        renderList(konuDiv, data, 'konu', onKonuClick);
    });
}

// Konu Tıklama Olayı (PDF Gösterimi)
function onKonuClick(item) {
    welcomeMsg.style.display = 'none';
    pdfContainer.style.display = 'flex';
    
    pdfBaslik.textContent = `${currentSinif} - ${currentDers} - ${item.konu}`;
    
    // PDF Yolu
    pdfViewer.src = item.dosya_yolu;
}

// kullanıcı adını sayfada gösterme scripti
function updateUserArea() {
    const el = document.getElementById('user-area');
    const user = localStorage.getItem('bozok_user');
    if(el) {
    el.innerHTML = user
      ? ('Hoş Geldin <strong>' + user + '</strong>')
      : 'Giriş Yapılmadı';
  }
}
  // Sayfa (DOM) tamamen yüklendiğinde fonksiyonu otomatik çalıştır.
document.addEventListener('DOMContentLoaded', updateUserArea);

//kullanıcı sözleşmesi scripti

 document.addEventListener('DOMContentLoaded', () => {
    // 1. Elemanları Seç
    const modal = document.getElementById('agreement-modal');
    const checkbox = document.getElementById('consent-check');
    const acceptBtn = document.getElementById('accept-btn');
    
    // 2. localStorage Kontrolü (Daha önce kabul etmiş mi?)
    const hasAccepted = localStorage.getItem('bozok_agreement_accepted');

    // Eğer kabul etmediyse, modalı göster (hidden sınıfını kaldır)
    if (!hasAccepted) {
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden'; // Arka plan kaydırmayı engelle
    }

    // 3. Checkbox Dinleyicisi (Butonu aç/kapa)
    checkbox.addEventListener('change', (e) => {
      acceptBtn.disabled = !e.target.checked; // Seçiliyse aktif, değilse pasif
    });

    // 4. Kabul Et Butonu Dinleyicisi
    acceptBtn.addEventListener('click', () => {
      // Tarayıcıya kaydet (Kalıcı olması için)
      localStorage.setItem('bozok_agreement_accepted', 'true');
      
      // Modalı gizle
      modal.classList.add('hidden');
      document.body.style.overflow = ''; // Kaydırmayı tekrar aç
      
      // Hoşgeldin efekti
      console.log('Kullanıcı sözleşmeyi kabul etti.');
    });
});