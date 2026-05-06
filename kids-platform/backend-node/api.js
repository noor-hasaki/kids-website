/**
 * api.js — طبقة الاتصال بين Frontend وBackend
 * يُضاف في جميع الصفحات: <script src="api.js"></script>
 *
 * يحل محل جميع عمليات localStorage ويتواصل مع Node.js API على Port 3000
 */

// ═══════════════════════════════════════════════════════════════
// 1. الإعداد الأساسي
// ═══════════════════════════════════════════════════════════════

const API_BASE = 'http://localhost:3000/api';

/**
 * دالة الطلب المركزية — تُضيف التوكن تلقائياً وتعالج الأخطاء
 */
async function apiRequest(endpoint, options = {}) {
    const token = localStorage.getItem('token');

    const config = {
        headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: `Bearer ${token}` }),
            ...options.headers
        },
        ...options
    };

    if (config.body && typeof config.body === 'object') {
        config.body = JSON.stringify(config.body);
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, config);
        const data = await response.json();

        // إذا انتهت صلاحية التوكن، جرّب تجديده تلقائياً
        if (response.status === 401 && data.code === 'TOKEN_EXPIRED') {
            const renewed = await renewToken();
            if (renewed) {
                // أعد الطلب بتوكن جديد
                config.headers.Authorization = `Bearer ${localStorage.getItem('token')}`;
                const retry = await fetch(`${API_BASE}${endpoint}`, config);
                return retry.json();
            } else {
                // فشل التجديد — أعد للصفحة الرئيسية
                Auth.logout();
                return { success: false, error: 'انتهت الجلسة', code: 'SESSION_EXPIRED' };
            }
        }

        return data;

    } catch (err) {
        console.error(`❌ API Error [${endpoint}]:`, err);
        return {
            success: false,
            error: 'تعذّر الاتصال بالخادم. تحقق من اتصال الإنترنت.',
            code: 'NETWORK_ERROR'
        };
    }
}

/** تجديد Access Token باستخدام Refresh Token */
async function renewToken() {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return false;

    const data = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
    }).then(r => r.json());

    if (data.success && data.data?.token) {
        localStorage.setItem('token', data.data.token);
        return true;
    }
    return false;
}


// ═══════════════════════════════════════════════════════════════
// 2. Auth API — التسجيل والدخول
// ═══════════════════════════════════════════════════════════════

const Auth = {

    /**
     * تسجيل ولي أمر جديد + إنشاء طفل
     * يُستخدَم في: script.js (login.html)
     *
     * @param {Object} parentData - { name, email, password }
     * @param {Object} childData  - { name, age, gender, pin, avatarId }
     */
    async register(parentData, childData) {
        // 1. تسجيل ولي الأمر
        const reg = await apiRequest('/auth/parent/register', {
            method: 'POST',
            body: parentData
        });

        if (!reg.success) return reg;

        // حفظ التوكن
        localStorage.setItem('token',         reg.data.token);
        localStorage.setItem('refreshToken',  reg.data.refreshToken);
        localStorage.setItem('parentId',      reg.data.parent.id);
        localStorage.setItem('parentName',    reg.data.parent.name);
        localStorage.setItem('parentEmail',   reg.data.parent.email);

        // 2. إنشاء الطفل مباشرة
        if (childData) {
            const child = await Children.create(childData);
            if (child.success) {
                localStorage.setItem('childId', child.data.id);
            }
        }

        return reg;
    },

    /**
     * تسجيل دخول ولي الأمر
     * يُستخدَم في: login.html
     */
    async loginParent(email, password) {
        const data = await apiRequest('/auth/parent/login', {
            method: 'POST',
            body: { email, password }
        });

        if (data.success) {
            localStorage.setItem('token',         data.data.token);
            localStorage.setItem('refreshToken',  data.data.refreshToken);
            localStorage.setItem('parentId',      data.data.parent.id);
            localStorage.setItem('parentName',    data.data.parent.name);
            localStorage.setItem('parentEmail',   data.data.parent.email);

            // حفظ أول طفل إن وُجد
            if (data.data.children?.length > 0) {
                const firstChild = data.data.children[0];
                localStorage.setItem('childId', firstChild.id);
            }
        }

        return data;
    },

    /**
     * دخول الطفل بالـ PIN
     * يُستخدَم في: parents.js (enterChildMode)
     */
    async loginChild(childId, pin) {
        const data = await apiRequest('/auth/child/login', {
            method: 'POST',
            body: { childId, pin }
        });

        if (data.success) {
            // حفظ توكن الطفل بشكل منفصل
            localStorage.setItem('childToken', data.data.token);
            localStorage.setItem('childId',    data.data.child.id);
            localStorage.setItem('childName',  data.data.child.name);
            localStorage.setItem('activeChildMode', 'true');
        }

        return data;
    },

    /** تسجيل الخروج الكامل */
    async logout() {
        const refreshToken = localStorage.getItem('refreshToken');
        await apiRequest('/auth/logout', {
            method: 'POST',
            body: { refreshToken }
        }).catch(() => {});

        // مسح جميع البيانات المحلية
        localStorage.clear();
        window.location.href = 'index.html';
    },

    /** التحقق من وجود جلسة نشطة */
    isAuthenticated() {
        return !!localStorage.getItem('token');
    },

    /** الحصول على معلومات ولي الأمر من localStorage */
    getParentInfo() {
        return {
            id:    localStorage.getItem('parentId'),
            name:  localStorage.getItem('parentName'),
            email: localStorage.getItem('parentEmail')
        };
    }
};


// ═══════════════════════════════════════════════════════════════
// 3. Parents API — لوحة تحكم الأهل
// ═══════════════════════════════════════════════════════════════

const Parents = {

    /** GET /api/parents/me */
    async getMe() {
        return apiRequest('/parents/me');
    },

    /** PUT /api/parents/me */
    async updateMe(data) {
        return apiRequest('/parents/me', { method: 'PUT', body: data });
    },

    /**
     * GET /api/parents/me/children
     * يُستخدَم في: parents.js (displayChildProfile)
     */
    async getMyChildren() {
        return apiRequest('/parents/me/children');
    },

    /**
     * GET /api/parents/me/stats
     * يُستخدَم في: parents.js (loadAnalytics)
     */
    async getMyStats() {
        return apiRequest('/parents/me/stats');
    }
};


// ═══════════════════════════════════════════════════════════════
// 4. Children API — إدارة الأطفال
// ═══════════════════════════════════════════════════════════════

const Children = {

    /**
     * POST /api/children
     * يُستخدَم في: script.js (تسجيل الطفل)
     */
    async create(data) {
        return apiRequest('/children', { method: 'POST', body: data });
    },

    /** GET /api/children/:id */
    async get(id) {
        return apiRequest(`/children/${id}`);
    },

    /**
     * PUT /api/children/:id
     * يُستخدَم في: parents.js (saveChildUpdates)
     */
    async update(id, data) {
        return apiRequest(`/children/${id}`, { method: 'PUT', body: data });
    },

    /**
     * GET /api/children/:id/progress
     * يُستخدَم في: dashboard.js (loadProgressStats)
     */
    async getProgress(id) {
        id = id || localStorage.getItem('childId');
        return apiRequest(`/children/${id}/progress`);
    },

    /** GET /api/children/:id/activities */
    async getActivities(id, params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/children/${id}/activities${query ? '?' + query : ''}`);
    },

    /**
     * GET /api/children/:id/achievements
     * يُستخدَم في: achievements.html
     */
    async getAchievements(id) {
        id = id || localStorage.getItem('childId');
        return apiRequest(`/children/${id}/achievements`);
    },

    /**
     * GET /api/children/:id/stats/summary
     * يُستخدَم في: parents.js (loadAnalytics)
     */
    async getStatsSummary(id) {
        return apiRequest(`/children/${id}/stats/summary`);
    }
};


// ═══════════════════════════════════════════════════════════════
// 5. Activities API — تسجيل الأنشطة
// ═══════════════════════════════════════════════════════════════

const Activities = {

    /**
     * POST /api/activities/complete
     * يُستخدَم في: dashboard.js (saveSavedProgress)
     * وفي جميع صفحات الأنشطة عند انتهاء كل نشاط
     *
     * @param {string} activityType - نوع النشاط
     * @param {number} starsEarned  - النجوم المكتسبة
     * @param {number} score        - النتيجة
     * @param {number} durationMin  - المدة بالدقائق
     * @param {Object} metadata     - تفاصيل إضافية
     */
    async complete(activityType, starsEarned = 0, score = 0, durationMin = 0, metadata = {}) {
        // الأنشطة تتطلب توكن الطفل
        const childToken = localStorage.getItem('childToken');
        return apiRequest('/activities/complete', {
            method: 'POST',
            headers: { Authorization: `Bearer ${childToken}` },
            body: { activityType, starsEarned, score, durationMin, metadata }
        });
    },

    /**
     * POST /api/activities/save-drawing
     * يُستخدَم في: activities/drawing.html
     */
    async saveDrawing(imageData, title = 'رسمة جميلة') {
        const childToken = localStorage.getItem('childToken');
        return apiRequest('/activities/save-drawing', {
            method: 'POST',
            headers: { Authorization: `Bearer ${childToken}` },
            body: { imageData, title }
        });
    },

    /** GET /api/activities/leaderboard */
    async getLeaderboard() {
        return apiRequest('/activities/leaderboard');
    }
};


// ═══════════════════════════════════════════════════════════════
// 6. دوال التوافق مع الكود القديم (Backwards Compatibility)
//    تُحاكي واجهة localStorage القديمة لكنها تستخدم API
// ═══════════════════════════════════════════════════════════════

/**
 * استبدال getParentSession() القديمة
 * تُرجع بيانات من localStorage (تُملأ عند تسجيل الدخول)
 */
function getParentSession() {
    const token = localStorage.getItem('token');
    if (!token) return null;

    return {
        isAuthenticated: true,
        email: localStorage.getItem('parentEmail'),
        parentName: localStorage.getItem('parentName'),
        parentId: localStorage.getItem('parentId')
    };
}

/**
 * استبدال getChildData() القديمة
 * تُرجع بيانات الطفل المخزنة محلياً
 */
function getChildData() {
    const childId = localStorage.getItem('childId');
    if (!childId) return null;

    return {
        id:     childId,
        name:   localStorage.getItem('childName')   || '',
        gender: localStorage.getItem('childGender') || '',
        age:    localStorage.getItem('childAge')    || ''
    };
}

/**
 * استبدال logout() القديمة
 */
function logout() {
    Auth.logout();
}


// ═══════════════════════════════════════════════════════════════
// 7. دوال مساعدة لعرض الأخطاء والنجاحات
// ═══════════════════════════════════════════════════════════════

const UI = {
    /** عرض رسالة نجاح */
    showSuccess(msg) {
        console.log('✅', msg);
        // يمكن استبدالها بـ Toast notification
        const el = document.getElementById('apiSuccessMsg');
        if (el) { el.textContent = msg; el.style.display = 'block'; }
    },

    /** عرض رسالة خطأ */
    showError(msg) {
        console.error('❌', msg);
        const el = document.getElementById('apiErrorMsg');
        if (el) { el.textContent = msg; el.style.display = 'block'; }
        else alert('❌ ' + msg);
    },

    /** إظهار مؤشر التحميل */
    showLoading(selector) {
        const el = document.querySelector(selector);
        if (el) el.classList.add('loading');
    },

    /** إخفاء مؤشر التحميل */
    hideLoading(selector) {
        const el = document.querySelector(selector);
        if (el) el.classList.remove('loading');
    }
};


// ═══════════════════════════════════════════════════════════════
// 8. Auto-init — التحقق من الجلسة عند تحميل الصفحة
// ═══════════════════════════════════════════════════════════════

(function autoInit() {
    const page = window.location.pathname.split('/').pop();

    // صفحات تتطلب جلسة ولي أمر
    const parentPages = ['parents.html', 'parents.htm'];
    // صفحات تتطلب جلسة طفل
    const childPages  = ['dashboard.html', 'dashboard.htm', 'achievements.html'];
    // صفحات الأنشطة
    const activityPages = ['drawing.html', 'games.html', 'math.html', 'stories.html', 'vocabulary.html'];

    if (parentPages.includes(page) && !Auth.isAuthenticated()) {
        window.location.href = '../index.html';
    }

    if ([...childPages, ...activityPages].includes(page)) {
        const childToken = localStorage.getItem('childToken');
        if (!childToken && !Auth.isAuthenticated()) {
            window.location.href = '../parents.html';
        }
    }
})();

// تصدير للاستخدام في Node.js / module environments
if (typeof module !== 'undefined') {
    module.exports = { Auth, Parents, Children, Activities };
}

console.log('🌟 Kids Platform API Client محمّل بنجاح');
