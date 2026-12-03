const getApiBase = () => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (!envUrl) return '/api';
  const clean = envUrl.trim().replace(/\/+$/, '');
  return clean.endsWith('/api') ? clean : `${clean}/api`;
};

const API_BASE = getApiBase();

const getHeaders = (isFormData = false) => {
  const token = localStorage.getItem('gharvault_token');
  const userStr = localStorage.getItem('gharvault_user');
  let familyId = null;
  try {
    if (userStr) {
      const u = JSON.parse(userStr);
      familyId = u?.familyId?._id || u?.familyId;
    }
  } catch (e) {}

  const headers = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (token && token !== 'null' && token !== 'undefined') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (familyId) {
    headers['x-family-id'] = familyId.toString();
  }
  const customGeminiKey = localStorage.getItem('gharvault_gemini_key');
  if (customGeminiKey) {
    headers['x-gemini-api-key'] = customGeminiKey.trim();
  }
  return headers;
};

// Lightweight in-flight deduplication + short-TTL GET cache + Offline localStorage fallback
const GET_CACHE_TTL_MS = 8000;
const getCache = new Map();
const inflightRequests = new Map();

const getCacheKey = (url, headers = {}) =>
  `${headers['Authorization'] || ''}|${headers['x-family-id'] || ''}|${url}`;

const getOfflineStorageKey = (url, headers = {}) =>
  `gv_offline_${headers['x-family-id'] || 'default'}_${url}`;

const isOfflineCacheableUrl = (url = '') =>
  /\/(auth\/me|documents|family\/members|family\/current|family\/emergency|categories)(\/|\?|$)/.test(url);

const saveOfflineSnapshot = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify({ data, savedAt: Date.now() }));
  } catch (e) {}
};

const readOfflineSnapshot = (key) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.data || null;
  } catch {
    return null;
  }
};

const request = async (url, options = {}) => {
  const method = (options.method || 'GET').toUpperCase();
  const isCacheableGet = method === 'GET' && !options.skipCache;

  if (isCacheableGet) {
    const key = getCacheKey(url, options.headers);
    const cached = getCache.get(key);
    if (cached && Date.now() - cached.ts < GET_CACHE_TTL_MS) {
      return cached.data;
    }
    if (inflightRequests.has(key)) {
      return inflightRequests.get(key);
    }

    const promise = (async () => {
      try {
        const res = await fetch(url, options);
        let data = {};
        try {
          data = await res.json();
        } catch (e) {}

        if (!res.ok) {
          const errorMsg = data.error || data.message || `Request failed with status ${res.status}`;
          const err = new Error(errorMsg);
          err.status = res.status;
          err.data = data;
          throw err;
        }

        getCache.set(key, { data, ts: Date.now() });
        if (isOfflineCacheableUrl(url)) {
          saveOfflineSnapshot(getOfflineStorageKey(url, options.headers), data);
        }
        return data;
      } catch (err) {
        // Offline / Network error fallback: serve last saved local snapshot for Vault & Family docs
        if (err?.status === undefined && isOfflineCacheableUrl(url)) {
          const offlineData = readOfflineSnapshot(getOfflineStorageKey(url, options.headers));
          if (offlineData) {
            return offlineData;
          }
        }
        throw err;
      } finally {
        inflightRequests.delete(key);
      }
    })();

    inflightRequests.set(key, promise);
    return promise;
  }

  const res = await fetch(url, options);
  let data = {};
  try {
    data = await res.json();
  } catch (e) {
    // Non-JSON response
  }

  if (!res.ok) {
    const errorMsg = data.error || data.message || `Request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  // Any successful mutation invalidates cached GET responses so UI stays fresh
  if (method !== 'GET') {
    getCache.clear();
  }

  return data;
};

export const api = {
  invalidateCache() {
    getCache.clear();
  },
  clearOfflineCache() {
    getCache.clear();
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('gv_offline_')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_OFFLINE_CACHE' });
      }
    } catch {}
  },
  // Auth
  async syncAuth(userData = {}) {
    return request(`${API_BASE}/auth/sync`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(userData),
    });
  },

  async loginWithGoogle(userData = {}) {
    return request(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(userData),
    });
  },

  async getMe() {
    return request(`${API_BASE}/auth/me`, {
      headers: getHeaders(),
    });
  },

  async verifyMpin(mpin) {
    return request(`${API_BASE}/auth/verify-mpin`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ mpin }),
    });
  },

  async setMpin(mpin) {
    return request(`${API_BASE}/auth/set-mpin`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ mpin }),
    });
  },

  async logout() {
    try {
      return await request(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: getHeaders(),
      });
    } catch (e) {
      return { success: true };
    }
  },

  // User Profile
  async getProfile() {
    return request(`${API_BASE}/users/profile`, {
      headers: getHeaders(),
    });
  },

  async updateProfile(profileData) {
    return request(`${API_BASE}/users/profile`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(profileData),
    });
  },

  async uploadAvatar(formData) {
    return request(`${API_BASE}/users/avatar`, {
      method: 'POST',
      headers: getHeaders(true),
      body: formData,
    });
  },

  // Family
  async getFamily() {
    return request(`${API_BASE}/family/current`, {
      headers: getHeaders(),
    });
  },

  async updateFamilyName(name) {
    return request(`${API_BASE}/family/current`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ name }),
    });
  },

  async getEmergencyCard() {
    return request(`${API_BASE}/family/emergency-card`, {
      headers: getHeaders(),
    });
  },

  async setupFamily(data) {
    return request(`${API_BASE}/family/setup`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async verifyInviteCode(inviteCode) {
    return request(`${API_BASE}/family/verify-code/${encodeURIComponent(inviteCode)}`, {
      headers: getHeaders(),
    });
  },

  async joinFamily(data) {
    return request(`${API_BASE}/family/join`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async getMembers() {
    return request(`${API_BASE}/family/members`, {
      headers: getHeaders(),
    });
  },

  async getMember(id) {
    return request(`${API_BASE}/family/members/${id}`, {
      headers: getHeaders(),
    });
  },

  async addMember(data) {
    return request(`${API_BASE}/family/members`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async updateMember(id, data) {
    return request(`${API_BASE}/family/members/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async transferOwnership(newAdminId) {
    return request(`${API_BASE}/family/transfer-ownership`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ newAdminId }),
    });
  },

  async deleteMember(id, options = {}) {
    const params = new URLSearchParams();
    if (options.deleteDocuments) params.append('deleteDocuments', 'true');
    if (options.keepOldCopy !== undefined) params.append('keepOldCopy', String(options.keepOldCopy));
    const query = params.toString() ? `?${params.toString()}` : '';

    return request(`${API_BASE}/family/members/${id}${query}`, {
      method: 'DELETE',
      headers: getHeaders(),
      body: JSON.stringify(options),
    });
  },

  // Documents
  async getDocuments(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`${API_BASE}/documents?${query}`, {
      headers: getHeaders(),
    });
  },

  async getDocument(id) {
    return request(`${API_BASE}/documents/${id}`, {
      headers: getHeaders(),
    });
  },

  async scanDocument(formData, options = {}) {
    return request(`${API_BASE}/documents/ai-scan`, {
      method: 'POST',
      headers: getHeaders(true),
      body: formData,
      signal: options.signal,
    });
  },

  async checkDuplicate(data) {
    return request(`${API_BASE}/documents/check-duplicate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async askVaultAI(query, options = {}) {
    return request(`${API_BASE}/documents/ask-ai`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ query }),
      signal: options.signal,
    });
  },

  async askVaultAIAudio(formData, options = {}) {
    return request(`${API_BASE}/documents/ask-ai-audio`, {
      method: 'POST',
      headers: getHeaders(true),
      body: formData,
      signal: options.signal,
    });
  },

  async uploadDocument(formData) {
    return request(`${API_BASE}/documents/upload`, {
      method: 'POST',
      headers: getHeaders(true),
      body: formData,
    });
  },

  async updateDocument(id, data) {
    const isFormData = data instanceof FormData;
    try {
      return await request(`${API_BASE}/documents/${id}`, {
        method: 'PUT',
        headers: getHeaders(isFormData),
        body: isFormData ? data : JSON.stringify(data),
      });
    } catch (err) {
      if (err.status === 404) {
        return await request(`${API_BASE}/documents/${id}/update`, {
          method: 'POST',
          headers: getHeaders(isFormData),
          body: isFormData ? data : JSON.stringify(data),
        });
      }
      throw err;
    }
  },

  async detectDocumentBounds(payload) {
    return request(`${API_BASE}/documents/detect-bounds`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
  },

  async createShareLink(id, options = {}) {
    const payload = {};
    if (typeof options.durationMinutes === 'number' && !isNaN(options.durationMinutes)) {
      payload.durationMinutes = options.durationMinutes;
    }
    if (typeof options.expiresInHours === 'number' && !isNaN(options.expiresInHours)) {
      payload.expiresInHours = options.expiresInHours;
    }
    if (options.password) {
      payload.password = options.password;
    }

    return request(`${API_BASE}/documents/${id}/share-link`, {
      method: 'POST',
      headers: {
        ...getHeaders(),
        'x-client-origin': typeof window !== 'undefined' ? window.location.origin : '',
      },
      body: JSON.stringify(payload),
    });
  },

  async revokeShareLink(id) {
    return request(`${API_BASE}/documents/${id}/share-link`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
  },

  async getSharedDocument(token, password = '') {
    const headers = {};
    if (password) {
      headers['x-share-password'] = password;
    }
    return request(`${API_BASE}/documents/shared/${token}`, {
      headers,
    });
  },

  async notifySharedDownload(token) {
    try {
      return await request(`${API_BASE}/documents/shared/${token}/download-notify`, {
        method: 'POST',
      });
    } catch (e) {
      return { success: false };
    }
  },

  async updateWhoCanView(id, whoCanView) {
    return request(`${API_BASE}/documents/${id}/who-can-view`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ whoCanView }),
    });
  },

  async updateMpinProtection(id, isMpinProtected) {
    return request(`${API_BASE}/documents/${id}/mpin-protection`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ isMpinProtected }),
    });
  },

  async deleteDocument(id) {
    return request(`${API_BASE}/documents/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
  },

  async notifyDownload(id) {
    try {
      return await request(`${API_BASE}/documents/${id}/download-notify`, {
        method: 'POST',
        headers: getHeaders(),
      });
    } catch (e) {
      // Non-blocking notification
      return { success: false, error: e.message };
    }
  },

  // Categories
  async getCategories() {
    return request(`${API_BASE}/categories`, {
      headers: getHeaders(),
    });
  },

  async createCategory(catData) {
    return request(`${API_BASE}/categories`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(catData),
    });
  },

  // Activity & Audit Ledger
  async getAuditLogs(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`${API_BASE}/audit?${query}`, {
      headers: getHeaders(),
    });
  },

  async getRecentActivity() {
    return request(`${API_BASE}/audit?limit=20`, {
      headers: getHeaders(),
    });
  },

  async verifyAuditChain() {
    return request(`${API_BASE}/audit/verify`, {
      method: 'POST',
      headers: getHeaders(),
    });
  },

  async getCryptographicManifest() {
    return request(`${API_BASE}/audit/manifest`, {
      headers: getHeaders(),
    });
  },

  // Notifications
  async getNotifications() {
    return request(`${API_BASE}/notifications`, {
      headers: getHeaders(),
    });
  },

  async markNotificationRead(id) {
    return request(`${API_BASE}/notifications/${id}/read`, {
      method: 'PUT',
      headers: getHeaders(),
    });
  },

  async markAllNotificationsRead() {
    return request(`${API_BASE}/notifications/read-all`, {
      method: 'PUT',
      headers: getHeaders(),
    });
  },

  // Break-Glass Protocol
  async getBreakGlass() {
    return request(`${API_BASE}/break-glass`, {
      headers: getHeaders(),
    });
  },

  async armBreakGlass(data = {}) {
    return request(`${API_BASE}/break-glass/arm`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async cancelBreakGlass() {
    return request(`${API_BASE}/break-glass/cancel`, {
      method: 'POST',
      headers: getHeaders(),
    });
  },

  async triggerBreakGlass() {
    return request(`${API_BASE}/break-glass/trigger`, {
      method: 'POST',
      headers: getHeaders(),
    });
  },

  // Quorum Multi-Signature Requests
  async getQuorumRequests() {
    return request(`${API_BASE}/quorum`, {
      headers: getHeaders(),
    });
  },

  async createQuorumRequest(data = {}) {
    return request(`${API_BASE}/quorum/request`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async signQuorumRequest(id, data = {}) {
    return request(`${API_BASE}/quorum/${id}/sign`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  // Web Push Notifications
  async getVapidPublicKey() {
    return request(`${API_BASE}/push/public-key`, {
      headers: getHeaders(),
    });
  },

  async subscribePush(data = {}) {
    return request(`${API_BASE}/push/subscribe`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async unsubscribePush(data = {}) {
    return request(`${API_BASE}/push/unsubscribe`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async sendPushBroadcast(data = {}) {
    return request(`${API_BASE}/push/send-broadcast`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async getPushStatus() {
    return request(`${API_BASE}/push/status`, {
      headers: getHeaders(),
    });
  },

  async getGatexStats() {
    return request(`${API_BASE}/gatex/stats`, {
      headers: getHeaders(),
    });
  },

  // Gas Cylinder Tracker
  async getGasSummary() {
    return request(`${API_BASE}/gas`, {
      headers: getHeaders(),
    });
  },

  async addGasCylinder(data) {
    return request(`${API_BASE}/gas`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async startGasCylinder(id, data = {}) {
    return request(`${API_BASE}/gas/${id}/start`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async deliverGasCylinder(id, data = {}) {
    return request(`${API_BASE}/gas/${id}/deliver`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async markGasCylinderEmpty(id, data = {}) {
    return request(`${API_BASE}/gas/${id}/empty`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
  },

  async deleteGasCylinder(id) {
    return request(`${API_BASE}/gas/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
  },
};
