require('dotenv').config();
const { initDB } = require('./src/database/db');

initDB().then(() => {
    const app  = require('./src/app');
    const PORT = process.env.PORT || 3000;

    app.listen(PORT, () => {
        console.log('');
        console.log('🎉 ═══════════════════════════════════════════════');
        console.log('🚀 منصة نجوم التعلم — الخادم يعمل!');
        console.log('═══════════════════════════════════════════════════');
        console.log('');
        console.log(`🏠 الصفحة الرئيسية:    http://localhost:${PORT}/home.html`);
        console.log(`🔑 تسجيل الدخول:       http://localhost:${PORT}/login.html`);
        console.log(`🛡️  لوحة الإدارة:       http://localhost:${PORT}/admin.html`);
        console.log(`💚 Health Check:        http://localhost:${PORT}/health`);
        console.log('');
        console.log('⚠️  لا تستخدم Live Server — افتح الروابط أعلاه مباشرة!');
        console.log('═══════════════════════════════════════════════════');
    });

}).catch(err => {
    console.error('❌ فشل تهيئة قاعدة البيانات:', err);
    process.exit(1);
});