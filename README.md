# Video Downloader API (Viddly)

واجهة برمجية متكاملة لتحميل ومعالجة الفيديوهات من منصات متعددة (YouTube, TikTok, Facebook, Twitter/X, Instagram وغيرها) مع طابور معالجة خلفي سريع.

---

## 🚀 التشغيل السريع محلياً (Local Development)

### 1. المتطلبات:
- **MongoDB**: مثبت ويعمل محلياً على المنفذ `27017` (تم التأكد من تشغيله كخدمة تلقائية).
- **Redis**: مثبت ويعمل محلياً على المنفذ `6379`.
- **Bun** أو **Node.js** (v18+).
- **yt-dlp**: أحدث إصدار متوفر ومربوط بالمسار تلقائياً.

---

### 2. التشغيل بنقرة واحدة (Windows):
قم بتشغيل الملف:
```cmd
run-local.bat
```
يقوم هذا السكربت تلقائياً بفحص MongoDB و Redis وتشغيل الخادم مع معالج المهام (Worker).

---

### 3. التشغيل يدوياً عبر سطر الأوامر:

#### تشغيل خادم Redis (إذا لم يكن قيد التشغيل):
```bash
redis-server
```

#### تشغيل التطبيق بالكامل (الخادم + الـ Worker):
باستخدام Bun:
```bash
bun start
```
أو باستخدام Node.js:
```bash
npm run start:node
```

#### تشغيل الخادم فقط (تطوير):
```bash
bun run dev
# أو
npm run dev:node
```

#### تشغيل معالج التحميلات (Worker) فقط:
```bash
bun run worker
# أو
npm run worker:node
```

---

## 📡 الروابط الهامة (Endpoints)

| الرابط | الوصف |
|---|---|
| `http://localhost:5000/health` | فحص صحة الخادم واتصال قاعدة البيانات و Redis |
| `http://localhost:5000/api-docs` | توثيق الـ API التفاعلي (Swagger UI) |
| `POST /api/v1/download/info` | استخراج معلومات الفيديو والجودات المتاحة |
| `POST /api/v1/download/start` | إرسال طلب تحميل فيديو لطابور العمليات (BullMQ) |
| `GET /api/v1/download/status/:id` | معرفة حالة ونسبة تقدم التحميل |
| `GET /api/v1/download/file/:id` | تنزيل الملف النهائي المكتمل |
| `GET /api/v1/download/diagnose` | فحص أدوات التحميل والاتصال |
