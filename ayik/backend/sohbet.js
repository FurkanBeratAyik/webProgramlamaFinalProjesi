const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const port = 3003;

const app = express();
// Frontend dosyalarını sunmaya devam et
app.use('/', express.static(path.join(__dirname, '..', 'frontend')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws' });

let nextId = 1;
const clients = {}; 

// Mesajı herkese yayma fonksiyonu
function broadcast(obj){
  const s = JSON.stringify(obj);
  wss.clients.forEach(c => {
    if(c.readyState === WebSocket.OPEN) {
      try { c.send(s); } catch(e){}
    }
  });
}

// Bağlantı kopmaması için Heartbeat (Ping/Pong) sistemi
function noop(){}
function heartbeat(){ this.isAlive = true; }
const interval = setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(noop); } catch(e){}
  });
}, 30000);

// IP adresi
function getClientIp(req){
  if(!req || !req.headers) return (req && req.socket && req.socket.remoteAddress) || 'unknown';
  if (req.headers['cf-connecting-ip']) return req.headers['cf-connecting-ip'];
  if (req.headers['x-forwarded-for']) return req.headers['x-forwarded-for'].split(',')[0].trim();
  return req.socket.remoteAddress;
}

wss.on('connection', (ws, req) => {
  const id = nextId++;
  const ip = getClientIp(req);
  
  console.log(`[${id}] Yeni bağlantı: ${ip}`);
  
  clients[id] = { ws, ip, lastChat: 0, username: `Misafir-${id}` };

  ws.isAlive = true;
  ws.on('pong', heartbeat);

  ws.on('message', (message) => {
    let msg;
    try { 
      msg = JSON.parse(message.toString()); 
    } catch(e){ 
      return; // JSON hatalıysa işlem yapma
    }

    const type = msg.type || msg.tip;

    // --- İSİM BELİRLEME (Opsiyonel: Eğer kullanıcı adını girmek isterse) ---
    if (type === 'login' || type === 'join') {
        if(msg.username) {
            clients[id].username = String(msg.username).slice(0, 20);
        }
    }

    // --- CHAT SİSTEMİ ---
    if (type === 'chat' || type === 'say') {
      const raw = msg.text || msg.message || '';
      const text = String(raw).trim().slice(0, 500); // max 500 karakter
      if (!text) return;

      // Rate-limit: Spam engelleme (300ms)
      const now = Date.now();
      if (clients[id] && clients[id].lastChat && now - clients[id].lastChat < 300) {
        return;
      }
      if (clients[id]) clients[id].lastChat = now;

      // Gönderen ismini al
      const sender = (clients[id] && clients[id].username) ? clients[id].username : 'Anonim';
      const formatted = `${sender}: ${text}`; 

      console.log(`[Chat] ${formatted}`);
      
      // Mesajı herkese gönder
      broadcast({ type: 'chat', peer: id, message: formatted, ts: now, sender: sender });
    }
  });

  // Bağlantı koptuğunda temizlik yap
  ws.on('close', () => {
      console.log(`[${id}] Bağlantı ayrıldı.`);
      delete clients[id];
  });
});

// Sunucu kapanırken temizlik
process.on('SIGINT', () => {
  clearInterval(interval);
  wss.close(() => process.exit(0));
});

server.listen(port, () => {
    console.log(`Sunucu http://localhost:${port} adresinde çalışıyor`);
});