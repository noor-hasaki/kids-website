// src/app.js — نقطة تهيئة التطبيق

require('dotenv').config();

const express  = require('express');
const cors     = require('cors');
const helmet   = require('helmet');
const path     = require('path');
const fs       = require('fs');

const app = express();

// ── الـ Middleware الأساسية ────────────────────────────────────
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── CORS ──────────────────────────────────────────────────────
app.use(cors({
    origin: function(origin, callback) {
        callback(null, true); // Allow all origins in development
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-key'],
    credentials: true
}));

// ── الـ API Routes ───────────────────────────────────────────
app.use('/api/auth',       require('./routes/auth.routes'));
app.use('/api/parents',    require('./routes/parent.routes'));
app.use('/api/children',   require('./routes/child.routes'));
app.use('/api/activities', require('./routes/activity.routes'));
app.use('/api/internal',   require('./routes/internal.routes'));
app.use('/api/ai',         require('./routes/ai.routes'));      // ← نجّوم AI

// ── Static Frontend — البحث التلقائي عن مجلد frontend ──────
// يبحث في عدة مسارات محتملة حسب هيكل المشروع
const possiblePaths = [
    path.join(__dirname, '../../../frontend'),        // kids-platform/backend-node/src → kids-website-main/frontend
    path.join(__dirname, '../../frontend'),            // إذا كان الهيكل مختلف
    path.join(__dirname, '../../../../frontend'),      // إذا كان أعمق
    path.join(process.cwd(), '../frontend'),           // نسبة لمكان تشغيل npm start
    path.join(process.cwd(), '../../frontend'),        // مسار آخر محتمل
    path.join(process.cwd(), 'frontend'),              // إذا كان npm start من الجذر
];

let frontendPath = null;
for (const p of possiblePaths) {
    const resolved = path.resolve(p);
    if (fs.existsSync(resolved) && fs.existsSync(path.join(resolved, 'home.html'))) {
        frontendPath = resolved;
        break;
    }
}

if (frontendPath) {
    console.log('✅ Frontend found at:', frontendPath);
    app.use(express.static(frontendPath));
} else {
    console.error('');
    console.error('❌ ═══════════════════════════════════════════════');
    console.error('❌ لم يتم العثور على مجلد frontend!');
    console.error('❌ المسارات التي تم البحث فيها:');
    possiblePaths.forEach(p => {
        const resolved = path.resolve(p);
        const exists = fs.existsSync(resolved);
        console.error(`   ${exists ? '📁' : '❌'} ${resolved}`);
    });
    console.error('');
    console.error('💡 الحل: تأكد أن هيكل المجلدات هو:');
    console.error('   kids-website-main/');
    console.error('   ├── frontend/          ← هذا المجلد مطلوب');
    console.error('   └── kids-platform/');
    console.error('       └── backend-node/  ← أنت تشغّل من هنا');
    console.error('❌ ═══════════════════════════════════════════════');
    console.error('');
}

// ── Health Check ──────────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'منصة الأطفال تعمل بخير 🌟',
        frontendFound: !!frontendPath,
        frontendPath: frontendPath || 'NOT FOUND',
        cwd: process.cwd(),
        timestamp: new Date().toISOString()
    });
});

// ── Debug endpoint ───────────────────────────────────────────
app.get('/debug', (req, res) => {
    const info = {
        cwd: process.cwd(),
        dirname: __dirname,
        frontendPath: frontendPath || 'NOT FOUND',
        searchedPaths: possiblePaths.map(p => ({
            path: path.resolve(p),
            exists: fs.existsSync(path.resolve(p)),
            hasHomeHtml: fs.existsSync(path.join(path.resolve(p), 'home.html'))
        }))
    };
    res.json(info);
});

// ── Root redirect ────────────────────────────────────────────
app.get('/', (req, res) => {
    if (frontendPath && fs.existsSync(path.join(frontendPath, 'home.html'))) {
        return res.sendFile(path.join(frontendPath, 'home.html'));
    }
    res.status(503).send(`
        <html dir="rtl"><head><meta charset="UTF-8"><title>خطأ</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:60px;background:#1a0040;color:#fff;">
        <h1>⚠️ مجلد frontend غير موجود</h1>
        <p>الخادم يعمل لكن لم يتم العثور على ملفات الواجهة الأمامية.</p>
        <p>افتح <a href="/debug" style="color:#FFD700;">/debug</a> لرؤية المسارات المُجرَّبة.</p>
        <p>أو جرّب <a href="/health" style="color:#00E676;">/health</a> للتأكد أن الخادم يعمل.</p>
        </body></html>
    `);
});

// ── 404 Handler (بدون redirect لتجنب الحلقات!) ──────────────
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ success: false, error: 'المسار غير موجود', code: 'NOT_FOUND' });
    }
    // لا نعيد التوجيه أبداً — نعرض رسالة خطأ مباشرة
    res.status(404).send(`
        <html dir="rtl"><head><meta charset="UTF-8"><title>404</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:60px;background:#1a0040;color:#fff;">
        <h1>🔍 الصفحة غير موجودة</h1>
        <p>المسار <code style="color:#FFD700;">${req.path}</code> غير موجود.</p>
        <p><a href="/home.html" style="color:#00E676;">← الصفحة الرئيسية</a> | 
           <a href="/login.html" style="color:#FFD700;">تسجيل الدخول</a> |
           <a href="/debug" style="color:#00D4FF;">Debug</a></p>
        </body></html>
    `);
});

// ── Global Error Handler ──────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('🔥 Unhandled error:', err);
    res.status(500).json({ success: false, error: 'خطأ داخلي في الخادم', code: 'INTERNAL_ERROR' });
});

module.exports = app;