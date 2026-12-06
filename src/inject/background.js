/**
 * Chrome Extension Background Script for Vietnamese Novel Translation
 * Handles context menus, URL pattern matching, and browser automation
 */

// Constants and Configuration
const ADDNAME_WINDOW_PATH = "/src/browser_action/addname_window.html";

const CONTEXT_MENU_IDS = {
    COPY_ORIGINAL: "contextMenu_2",
    ADD_NAME: "contextMenu_3", 
    TRANSLATE_IMAGE: "contextMenu_4"
};

const SUPPORTED_NOVEL_SITES = {
    "uukanshu": [
        "uukanshu\\.com\\/b\\/(\\d+)\\/(\\d+)?(\\.html)?",
        "sj\\.uukanshu\\.com\\/\\/?book(?:_amp)?\\.aspx\\?id=(\\d+)",
        "sj\\.uukanshu\\.com\\/\\/?read\\.aspx\\?tid=(\\d+)&sid=(\\d+)"
    ],
    "69shu": ["69shu\\.com\\/(?:txt\\/)?(\\d+)\\/?(?:(\\d+))?"],
    "69shuorg": ["69shu\\.org\\/book[_\\/](\\d+)\\/(\\d+)?"],
    "shu008": ["shu008\\.com\\/(?:book|\\d+)\\/(\\d+)\\/(\\d+)?"],
    "xinyushuwu": ["xinyushuwu\\.com\\/\\d+\\/(\\d+)\\/(\\d+)?"],
    "xiaoqiangwx": ["xiaoqiangwx\\.org\\/(?:\\d+|book)\\/(\\d+)\\/?(?:(\\d+))?(\\.html)?"],
    "cuiweijux": ["cuiweijux\\.com\\/files\\/article\\/html\\/\\d+\\/(\\d+)\\/(\\d+)?(\\.html)?"],
    "aikanshu": ["aikanshu8\\.com\\/book\\/(\\d+)\\.html"],
    "kygnew": ["kygnew\\.com\\/\\d+\\/(\\d+)\\/(\\d+)?(\\.html)?"],
    "aikanshuba": ["aikanshuba\\.net\\/(?:\\d+|book)\\/(\\d+)\\/(\\d+)?(\\.html)?"],
    "biquge": ["biquge\\.com\\.cn\\/book\\/(\\d+)\\/(\\d+)?(\\.html)?"],
    "trxs": ["trxs\\.cc\\/tongren\\/(\\d+)\\/?(?:(\\d+))?(\\.html)?"],
    "ikshu8": ["ikshu8\\.com\\/book\\/(\\d+)\\/?(?:(\\d+))?(\\.html)?"],
    "shulinw": ["shulinw\\.com\\/(?:shu\\/|yuedu\\/|book\\/|\\d+\\/|modules\\/article\\/articleinfo\\.php\\?id=)(\\d+)(?:\\/)?([\\d]*)(\\.html)?"],
    "wuxia1": ["wuxia1\\.com\\/(?:shu\\/|yuedu\\/|book\\/|\\d+\\/|modules\\/article\\/articleinfo\\.php\\?id=)(\\d+)(?:\\/)?([\\d]*)(\\.html)?"],
    "shu05": ["shu05\\.com\\/\\d+[\\_\\/](\\d+)\\/([\\d]*)(\\.html)?"],
    "kuhu168": ["kuhu168\\.com\\/\\d+[\\_\\/](\\d+)\\/([\\d]*)(\\.html)?"],
    "2kxs": ["2kxs\\.org\\/\\d+[\\_\\/](\\d+)\\/([\\d]*)(\\.html)?"],
    "yikanxiaoshuo": ["yikanxiaoshuo\\.com\\/\\d+[\\_\\/](\\d+)\\/([\\d]*)(\\.html)?"],
    "8zwdu": ["8zwdu\\.com\\/\\d+[\\_\\/](\\d+)\\/([\\d]*)(\\.html)?"],
    "kanmaoxian": ["kanmaoxian\\.com\\/(?:book|\\d+)\\/(\\d+)\\/?([\\d]*)(\\.html)?"],
    "kayegenet": ["kayege\\.net\\/(?:book|\\d+)[\\_\\/](\\d+)\\/?([\\d]*)(\\.html)?"],
    "4gxsw": ["4gxsw\\.com\\/(?:book|html\\/\\d+)\\/(\\d+)\\/?([\\d]*)(\\.html)?"],
    "qinqinxsw": ["qinqinxsw\\.com\\/(?:book|\\d+)[\\_\\/](\\d+)\\/?([\\d]*)(\\.html)?"],
    "read8": ["read8\\.net\\/(?:dushu)\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "ciweimao": ["ciweimao\\.com\\/book\\/(\\d+)"],
    "wkkshu": ["wkkshu\\.com\\/(?:xs\\/\\d+\\/|\\d+_)(\\d+)\\/([\\d]*)(\\.html)?"],
    "168kanshu": ["168kanshu\\.com\\/(?:xs\\/\\d+\\/|\\d+_)(\\d+)\\/([\\d]*)(\\.html)?"],
    "wanbentxt": ["wanbentxt\\.com\\/(\\d+)\\/([\\d_]*)(\\.html)?"],
    "38kanshu": ["mijiashe\\.com\\/(\\d+)\\/([\\d_]*)(\\.html)?"],
    "duanqingsi": ["duanqingsi\\.com\\/(\\d+)\\/([\\d_]*)(\\.html)?"],
    "faloo": ["\\.faloo\\.com\\/[pfboklithtm]+\\/(\\d+)(?:\\.html|\\/(\\d+)\\.html)?"],
    "qiuxiaoshuo": ["qiuxiaoshuo\\.com\\/(?:book|read)[\\/\\-](\\d+)[\\/\\-]?([\\d]*)"],
    "dibaqu123": ["dibaqu123\\.com\\/\\d+\\/(\\d+)\\/?([\\d]*)(\\.html)?"],
    "jiacuan": ["jiacuan\\.com\\/\\d+\\/(\\d+)\\/?([\\d]*)(\\.html)?"],
    "shubaow": ["shubaow\\.net\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "biqugeinfo": ["biquge\\.info\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "shumilou": ["shumilou\\.net\\/\\d+\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "xbiquge": ["xbiquge\\.cc\\/book\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "paoshu8": ["paoshu8\\.com\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "duokan8": ["duokan8\\.com\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "biqugecom": ["biquge\\.com\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "hetushu": ["hetushu\\.com\\/book\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "nofff": ["nofff\\.com\\/(\\d+)\\/([\\d]*)\\/?$"],
    "uuxs": ["uuxs\\.tw\\/ls\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "ranwenla": ["ranwen\\.la\\/files\\/article\\/\\d+\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "66wx": ["66wx\\.com\\/(\\d+)_\\d+\\/read([\\d]*)(\\.html)?"],
    "biqugexs": ["biqugexs\\.com\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "230book": ["230book\\.com\\/book\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "shumiloutw": ["shumilou\\.(?:co|tw)\\/book_(\\d+)\\/([\\d]*)(\\.html)?"],
    "biqubu": ["biqubu\\.com\\/book_(\\d+)\\/([\\d]*)(\\.html)?"],
    "521danmei": ["521danmei\\.org\\/read\\/(\\d+)\\/([\\d]*)\\/?$"],
    "bxwxorg": ["bxwxorg\\.com\\/read\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "qidian": ["qidian\\.com\\/(?:book|info)\\/(\\d+)"],
    "zwdu": ["zwdu\\.com\\/book\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "xingeweb": ["xingeweb\\.com\\/ddxs\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "zongheng": [
        "book\\.zongheng\\.com\\/chapter\\/(\\d+)\\/([\\d]*)(\\.html)?",
        "book\\.zongheng\\.com\\/book\\/(\\d+)(?:\\.html)?"
    ],
    "biqugese": ["biquge\\.se\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "qiushubang": ["qiushubang\\.com\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "xinshuhaige": ["xinshuhaige\\.com\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "oldtimescc": ["oldtimescc\\.cc\\/go\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "sinodan": ["sinodan\\.cc\\/view\\/([\\d]*)(\\.html)?"],
    "wuwuxs": ["wuwuxs\\.com\\/\\d+_(\\d+)\\/([\\d]*)(\\.html)?"],
    "hs313": ["hs313\\.net\\/book\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "shuchong": ["shuchong\\.info\\/chapter\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "shucw": ["shucw\\.com\\/html\\/\\d+\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "shumizu": ["shumizu\\.com\\/\\d+\\/(\\d+)\\/([\\d]*)(\\.html)?"],
    "tadu": ["tadu\\.com\\/book\\/(\\d+)\\/?([\\d]*)\\/?$"],
    "ptwxz": [
        "ptwxz\\.com\\/bookinfo\\/\\d+\\/(\\d+)\\.html",
        "ptwxz\\.com\\/html\\/\\d+\\/(\\d+)\\/(\\d+)\\.html",
        "ptwxz\\.com\\/html\\/\\d+\\/(\\d+)\\/"
    ]
};

const COMPILED_NOVEL_SITES = Object.entries(SUPPORTED_NOVEL_SITES).map(([host, patterns]) => ({
    host,
    regexes: patterns.map(pattern => new RegExp(pattern, 'i'))
}));

// URL Pattern Matching
/**
 * Tests if a URL matches any supported novel site pattern
 * @param {string} url - The URL to test
 * @returns {Object|false} Match object with host, bookid, and optional chapterid
 */
function parseNovelUrl(url) {
    if (!isValidUrl(url)) {
        return false;
    }

    for (const { host, regexes } of COMPILED_NOVEL_SITES) {
        for (const regex of regexes) {
            const match = regex.exec(url);

            if (match) {
                const result = { host, bookid: match[1] };

                if (match[2] && match[2] !== match[1] && /^[\d_\-]+$/.test(match[2])) {
                    result.chapterid = match[2];
                }

                return result;
            }
        }
    }

    return false;
}

/**
 * Validates if a string contains a valid URL
 * @param {string} str - String to validate
 * @returns {boolean} True if valid URL
 */
function isValidUrl(str) {
    const urlIndicators = ['.com', '.net', '.cn', '.org', '.vn', '.us', '.tk', '.cc', 'http'];
    return urlIndicators.some(indicator => str.includes(indicator));
}

// Standard ZH -> VI Translation & 2-Tier Cache Configuration (L1 RAM + L2 IndexedDB)
const STANDARD_CACHE_LIMIT = 600;
const STANDARD_BATCH_CHAR_LIMIT = 2400;
const STANDARD_BATCH_ITEM_LIMIT = 25;
const STANDARD_MAX_CONCURRENCY = 2;
const standardTranslationCache = new Map();

const IDB_NAME = "stv_translator_db";
const IDB_VERSION = 1;
const IDB_STORE = "standard_cache";
const IDB_MAX_ENTRIES = 12000;
const IDB_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const IDB_MAX_KEY_LENGTH = 4000;
const IDB_PRUNE_INTERVAL = 150;

let cacheDbPromise = null;
let idbWritesSincePrune = 0;

function openCacheDb() {
    if (cacheDbPromise) return cacheDbPromise;
    cacheDbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
                const store = db.createObjectStore(IDB_STORE, { keyPath: "k" });
                store.createIndex("ts", "ts", { unique: false });
            }
        };
        req.onsuccess = () => {
            const db = req.result;
            db.onclose = () => { cacheDbPromise = null; };
            db.onversionchange = () => {
                db.close();
                cacheDbPromise = null;
            };
            resolve(db);
        };
        req.onerror = () => {
            cacheDbPromise = null;
            reject(req.error || new Error("Failed to open IndexedDB"));
        };
    });
    return cacheDbPromise;
}

async function idbGetBatch(keys) {
    const resultMap = new Map();
    const uniqueKeys = Array.from(new Set(keys.filter(k => k.length <= IDB_MAX_KEY_LENGTH)));
    if (uniqueKeys.length === 0) return resultMap;

    try {
        const db = await openCacheDb();
        const now = Date.now();
        await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, "readonly");
            const store = tx.objectStore(IDB_STORE);
            for (const key of uniqueKeys) {
                const req = store.get(key);
                req.onsuccess = () => {
                    const rec = req.result;
                    if (rec && typeof rec.v === "string" && (now - (rec.ts || 0)) <= IDB_TTL_MS) {
                        resultMap.set(key, rec.v);
                    }
                };
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        });
    } catch (e) {
        // Ignore IndexedDB read errors so translation still works
    }
    return resultMap;
}

async function idbPutBatch(entries) {
    const validEntries = entries.filter(item => item.k && item.k.length <= IDB_MAX_KEY_LENGTH);
    if (validEntries.length === 0) return;

    try {
        const db = await openCacheDb();
        const now = Date.now();
        await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, "readwrite");
            const store = tx.objectStore(IDB_STORE);
            for (const item of validEntries) {
                store.put({ k: item.k, v: item.v, ts: now });
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        });
        idbWritesSincePrune += validEntries.length;
        if (idbWritesSincePrune >= IDB_PRUNE_INTERVAL) {
            idbWritesSincePrune = 0;
            pruneIdbCache().catch(() => {});
        }
    } catch (e) {
        // Ignore IndexedDB write errors
    }
}

async function pruneIdbCache() {
    const db = await openCacheDb();
    const cutoff = Date.now() - IDB_TTL_MS;

    // 1. Delete expired entries
    await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        const index = tx.objectStore(IDB_STORE).index("ts");
        const req = index.openCursor(IDBKeyRange.upperBound(cutoff));
        req.onsuccess = () => {
            const cursor = req.result;
            if (cursor) {
                cursor.delete();
                cursor.continue();
            }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
    });

    // 2. Enforce max entry cap (LRU by oldest timestamp)
    await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        const store = tx.objectStore(IDB_STORE);
        const countReq = store.count();
        countReq.onsuccess = () => {
            const total = countReq.result || 0;
            let toDelete = total - IDB_MAX_ENTRIES;
            if (toDelete <= 0) return;
            const index = store.index("ts");
            const cursorReq = index.openCursor();
            cursorReq.onsuccess = () => {
                const cursor = cursorReq.result;
                if (cursor && toDelete > 0) {
                    cursor.delete();
                    toDelete--;
                    cursor.continue();
                }
            };
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
    });
}

async function getIdbCacheCount() {
    try {
        const db = await openCacheDb();
        return await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, "readonly");
            const req = tx.objectStore(IDB_STORE).count();
            req.onsuccess = () => resolve(req.result || 0);
            req.onerror = () => resolve(0);
        });
    } catch (e) {
        return 0;
    }
}

async function clearAllStandardCache() {
    standardTranslationCache.clear();
    idbWritesSincePrune = 0;
    try {
        const db = await openCacheDb();
        await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch (e) {
        // Ignore IndexedDB clear errors
    }
}

async function exportAllStandardCache() {
    const db = await openCacheDb();
    const now = Date.now();
    const entries = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error("Export failed"));
    });
    const valid = entries
        .filter(item => item && typeof item.k === "string" && typeof item.v === "string" && (now - (item.ts || 0)) <= IDB_TTL_MS)
        .map(item => ({ k: item.k, v: item.v, ts: item.ts || now }));
    return {
        version: 1,
        exportedAt: new Date(now).toISOString(),
        count: valid.length,
        entries: valid
    };
}

async function importStandardCache(payload, replaceExisting = false) {
    let rawEntries = [];
    if (Array.isArray(payload)) {
        rawEntries = payload;
    } else if (payload && Array.isArray(payload.entries)) {
        rawEntries = payload.entries;
    } else if (payload && typeof payload === "object") {
        rawEntries = Object.entries(payload).map(([k, v]) => ({ k, v }));
    } else {
        throw new Error("Định dạng JSON cache không hợp lệ.");
    }

    const now = Date.now();
    const validEntries = [];
    let skippedCount = 0;

    for (const item of rawEntries) {
        if (!item || typeof item.k !== "string" || typeof item.v !== "string") {
            skippedCount++;
            continue;
        }
        if (!item.k.trim() || item.k.length > IDB_MAX_KEY_LENGTH) {
            skippedCount++;
            continue;
        }
        validEntries.push({
            k: item.k,
            v: item.v,
            ts: typeof item.ts === "number" && item.ts > 0 ? item.ts : now
        });
    }

    if (replaceExisting) {
        await clearAllStandardCache();
    }

    if (validEntries.length > 0) {
        const db = await openCacheDb();
        const CHUNK_SIZE = 500;
        for (let i = 0; i < validEntries.length; i += CHUNK_SIZE) {
            const slice = validEntries.slice(i, i + CHUNK_SIZE);
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, "readwrite");
                const store = tx.objectStore(IDB_STORE);
                for (const entry of slice) {
                    store.put(entry);
                    setStandardCache(entry.k, entry.v);
                }
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error("Import transaction failed"));
            });
        }
        await pruneIdbCache();
    }

    const totalCount = await getIdbCacheCount();
    return {
        importedCount: validEntries.length,
        skippedCount,
        totalCount
    };
}

const NOVEL_DOMAIN_KEYWORDS = [
    "sangtacviet", "69shu", "uukanshu", "qidian", "faloo", "ciweimao",
    "zongheng", "ptwxz", "biquge", "xbiquge", "hetushu", "tadu", "trxs",
    "shubaow", "paoshu8", "230book", "2kxs", "wanbentxt", "bxwxorg",
    "aikanshu8", "shu008", "xinyushuwu", "cuiweijux", "shulinw", "kanmaoxian",
    "duokan8", "521danmei", "sinodan", "xinshuhaige", "qiushubang"
];

/**
 * Checks whether a URL belongs to a known Chinese novel site
 * @param {string} url
 * @returns {boolean}
 */
function isNovelSiteUrl(url) {
    if (!url || typeof url !== "string") return false;
    if (parseNovelUrl(url)) return true;
    try {
        const host = new URL(url).hostname.toLowerCase();
        return NOVEL_DOMAIN_KEYWORDS.some(keyword => host.includes(keyword));
    } catch (e) {
        return false;
    }
}

function getNameScopeInfo(url) {
    if (!url || typeof url !== "string") {
        return { scopeKey: "", scopeLabel: "", isBook: false };
    }
    const parsedNovel = parseNovelUrl(url);
    if (parsedNovel && parsedNovel.host && parsedNovel.bookid) {
        return {
            scopeKey: `book:${parsedNovel.host}:${parsedNovel.bookid}`,
            scopeLabel: `${parsedNovel.host} #${parsedNovel.bookid}`,
            isBook: true
        };
    }
    try {
        const parsedUrl = new URL(url);
        if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
            const hostname = parsedUrl.hostname.toLowerCase();
            return {
                scopeKey: `site:${hostname}`,
                scopeLabel: hostname,
                isBook: false
            };
        }
    } catch (e) {}
    return { scopeKey: "", scopeLabel: "", isBook: false };
}

/**
 * Normalizes minor whitespace drifts around inline markers like [ 0 ] or [/ 0]
 * @param {string} translated
 * @param {string} original
 * @returns {string}
 */
function normalizeInlineMarkers(translated, original) {
    if (!original || !/\[\d+\]/.test(original)) return translated;
    return translated
        .replace(/\[\s*(\d+)\s*\]/g, "[$1]")
        .replace(/\[\s*\/\s*(\d+)\s*\]/g, "[/$1]");
}

function setStandardCache(key, value) {
    if (standardTranslationCache.has(key)) {
        standardTranslationCache.delete(key);
    } else if (standardTranslationCache.size >= STANDARD_CACHE_LIMIT) {
        const oldestKey = standardTranslationCache.keys().next().value;
        standardTranslationCache.delete(oldestKey);
    }
    standardTranslationCache.set(key, value);
}

const GOOGLE_TIMEOUT_MS = 4500;
const EDGE_TIMEOUT_MS = 10000;
const GOOGLE_COOLDOWN_MS = 5 * 60 * 1000;
let googleBlockedUntil = 0;

async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function fetchGoogleGtx(text) {
    const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=zh-CN&tl=vi&dt=t";
    const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
        },
        body: "q=" + encodeURIComponent(text)
    }, GOOGLE_TIMEOUT_MS);
    if (!response.ok) {
        throw new Error(`GTX HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error("Invalid GTX response format");
    }
    return data[0].map(part => (Array.isArray(part) && part[0]) ? part[0] : "").join("");
}

async function fetchGoogleClients5(text) {
    const url = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=zh-CN&tl=vi";
    const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
        },
        body: "q=" + encodeURIComponent(text)
    }, GOOGLE_TIMEOUT_MS);
    if (!response.ok) {
        throw new Error(`Clients5 HTTP ${response.status}`);
    }
    const data = await response.json();
    if (typeof data === "string") return data;
    if (Array.isArray(data) && typeof data[0] === "string") return data[0];
    if (Array.isArray(data) && Array.isArray(data[0]) && typeof data[0][0] === "string") {
        return data[0][0];
    }
    throw new Error("Invalid Clients5 response format");
}

async function fetchMicrosoftEdgeBatch(texts) {
    const url = "https://edge.microsoft.com/translate/translatetext?from=zh-Hans&to=vi&isEnterpriseClient=false";
    const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json; charset=UTF-8"
        },
        body: JSON.stringify(texts)
    }, EDGE_TIMEOUT_MS);
    if (!response.ok) {
        throw new Error(`Edge HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data) || data.length !== texts.length) {
        throw new Error("Invalid Edge response format");
    }
    return data.map((entry, idx) => {
        const translated = entry && Array.isArray(entry.translations) && entry.translations[0] && typeof entry.translations[0].text === "string"
            ? entry.translations[0].text
            : texts[idx];
        return normalizeInlineMarkers(translated, texts[idx]);
    });
}

const GOOGLE_SINGLE_MAX_CHARS = 4000;

function splitLongTextForGoogle(text, maxLen = GOOGLE_SINGLE_MAX_CHARS) {
    if (typeof text !== "string" || text.length <= maxLen) return [text];
    const parts = [];
    let remaining = text;
    while (remaining.length > maxLen) {
        const slice = remaining.slice(0, maxLen);
        let splitAt = -1;
        for (const sep of ["\n", "。", "！", "？", "!", "?", "；", ";", "，", ","]) {
            const idx = slice.lastIndexOf(sep);
            if (idx > Math.floor(maxLen * 0.4)) {
                splitAt = Math.max(splitAt, idx + 1);
            }
        }
        if (splitAt <= 0) {
            splitAt = maxLen;
        }
        parts.push(remaining.slice(0, splitAt));
        remaining = remaining.slice(splitAt);
    }
    if (remaining.length > 0) {
        parts.push(remaining);
    }
    return parts;
}

async function translateSinglePartViaGoogle(text) {
    try {
        return await fetchGoogleGtx(text);
    } catch (primaryErr) {
        return await fetchGoogleClients5(text);
    }
}

async function translateSingleViaGoogle(text) {
    if (typeof text !== "string" || text.length <= GOOGLE_SINGLE_MAX_CHARS) {
        return await translateSinglePartViaGoogle(text);
    }
    const parts = splitLongTextForGoogle(text, GOOGLE_SINGLE_MAX_CHARS);
    const translatedParts = [];
    for (const part of parts) {
        translatedParts.push(await translateSinglePartViaGoogle(part));
    }
    return translatedParts.join("");
}

async function translateBatchViaGoogle(chunkItems) {
    if (chunkItems.length === 1) {
        const translated = await translateSingleViaGoogle(chunkItems[0]);
        return [normalizeInlineMarkers(translated, chunkItems[0])];
    }

    const tokenId = Math.random().toString(36).slice(2, 6).toUpperCase();
    const parts = [];
    for (let i = 0; i < chunkItems.length; i++) {
        if (i > 0) parts.push(`\n<<<STV${tokenId}_${i}>>>\n`);
        parts.push(chunkItems[i]);
    }
    const joined = parts.join("");
    const rawTranslated = await translateSingleViaGoogle(joined);

    const separatorRegex = new RegExp(`\\s*<<<STV${tokenId}_(\\d+)>>>\\s*`, "g");
    const splitPieces = [];
    let lastIndex = 0;
    let expectedIdx = 1;
    let match;
    let validSplit = true;

    while ((match = separatorRegex.exec(rawTranslated)) !== null) {
        const foundIdx = parseInt(match[1], 10);
        if (foundIdx !== expectedIdx) {
            validSplit = false;
            break;
        }
        splitPieces.push(rawTranslated.slice(lastIndex, match.index));
        lastIndex = separatorRegex.lastIndex;
        expectedIdx++;
    }
    if (validSplit) {
        splitPieces.push(rawTranslated.slice(lastIndex));
    }

    if (validSplit && splitPieces.length === chunkItems.length) {
        return splitPieces.map((piece, idx) => normalizeInlineMarkers(piece.trim(), chunkItems[idx]));
    }

    // Fallback: translate individually via Google if the batch delimiter was altered
    const results = [];
    for (let i = 0; i < chunkItems.length; i++) {
        const single = await translateSingleViaGoogle(chunkItems[i]);
        results.push(normalizeInlineMarkers(single, chunkItems[i]));
    }
    return results;
}

async function translateBatchChunk(chunkItems) {
    const googleInCooldown = Date.now() < googleBlockedUntil;
    if (!googleInCooldown) {
        try {
            return await translateBatchViaGoogle(chunkItems);
        } catch (googleErr) {
            // Both Google endpoints failed/timed out -> cooldown and fall back to Microsoft Edge (3rd fallback)
            googleBlockedUntil = Date.now() + GOOGLE_COOLDOWN_MS;
            return await fetchMicrosoftEdgeBatch(chunkItems);
        }
    }

    try {
        return await fetchMicrosoftEdgeBatch(chunkItems);
    } catch (edgeErr) {
        // Retry Google once if Edge fails during cooldown
        const res = await translateBatchViaGoogle(chunkItems);
        googleBlockedUntil = 0;
        return res;
    }
}

async function runWithConcurrency(tasks, limit) {
    const results = new Array(tasks.length);
    let nextIndex = 0;

    async function worker() {
        while (nextIndex < tasks.length) {
            const current = nextIndex++;
            results[current] = await tasks[current]();
        }
    }

    const workers = [];
    const count = Math.min(limit, tasks.length);
    for (let i = 0; i < count; i++) {
        workers.push(worker());
    }
    await Promise.all(workers);
    return results;
}

/**
 * Translates an array of Chinese strings to Vietnamese using caching, batching, and concurrency control
 * @param {string[]} texts
 * @returns {Promise<string[]>}
 */
async function handleStandardBatchTranslate(texts) {
    if (!Array.isArray(texts) || texts.length === 0) return [];

    const output = new Array(texts.length);
    const l1Misses = [];

    for (let i = 0; i < texts.length; i++) {
        const raw = typeof texts[i] === "string" ? texts[i] : "";
        if (!raw.trim()) {
            output[i] = raw;
            continue;
        }
        if (standardTranslationCache.has(raw)) {
            const cached = standardTranslationCache.get(raw);
            setStandardCache(raw, cached);
            output[i] = cached;
        } else {
            l1Misses.push({ index: i, text: raw });
        }
    }

    if (l1Misses.length === 0) {
        return output;
    }

    // Check L2 IndexedDB cache for L1 misses
    const l2Hits = await idbGetBatch(l1Misses.map(item => item.text));
    const missingEntries = [];
    for (const item of l1Misses) {
        if (l2Hits.has(item.text)) {
            const cached = l2Hits.get(item.text);
            setStandardCache(item.text, cached);
            output[item.index] = cached;
        } else {
            missingEntries.push(item);
        }
    }

    if (missingEntries.length === 0) {
        return output;
    }

    // Deduplicate missing texts before batching so repeated strings are only translated once
    const uniqueMissingMap = new Map();
    for (const entry of missingEntries) {
        let group = uniqueMissingMap.get(entry.text);
        if (!group) {
            group = { text: entry.text, indices: [] };
            uniqueMissingMap.set(entry.text, group);
        }
        group.indices.push(entry.index);
    }

    const batches = [];
    let currentBatch = [];
    let currentChars = 0;

    for (const entry of uniqueMissingMap.values()) {
        const len = entry.text.length;
        if (
            currentBatch.length > 0 &&
            (currentChars + len > STANDARD_BATCH_CHAR_LIMIT || currentBatch.length >= STANDARD_BATCH_ITEM_LIMIT)
        ) {
            batches.push(currentBatch);
            currentBatch = [];
            currentChars = 0;
        }
        currentBatch.push(entry);
        currentChars += len;
    }
    if (currentBatch.length > 0) {
        batches.push(currentBatch);
    }

    const newlyTranslated = [];
    let failedBatches = 0;
    let lastBatchError = null;
    const tasks = batches.map(batch => async () => {
        try {
            const translatedList = await translateBatchChunk(batch.map(item => item.text));
            for (let i = 0; i < batch.length; i++) {
                const item = batch[i];
                const translated = translatedList[i] ?? item.text;
                for (const idx of item.indices) {
                    output[idx] = translated;
                }
                setStandardCache(item.text, translated);
                newlyTranslated.push({ k: item.text, v: translated });
            }
        } catch (err) {
            failedBatches++;
            lastBatchError = err;
            for (const item of batch) {
                for (const idx of item.indices) {
                    output[idx] = null;
                }
            }
        }
    });

    await runWithConcurrency(tasks, STANDARD_MAX_CONCURRENCY);
    if (newlyTranslated.length > 0) {
        await idbPutBatch(newlyTranslated);
    }
    if (failedBatches === batches.length && lastBatchError) {
        throw lastBatchError;
    }
    return output;
}

const DEFAULT_STV_SERVER = "comic.sangtacvietcdn.xyz/tsm.php?cdn=";
const ALLOWED_STV_SERVERS = new Set([
    DEFAULT_STV_SERVER,
    "sangtacviet.com",
    "sangtacviet.app"
]);
const NOVEL_TIMEOUT_MS = 12000;

async function handleNovelTranslate(content, server) {
    if (typeof content !== "string" || !content) {
        return "";
    }
    const safeServer = ALLOWED_STV_SERVERS.has(server) ? server : DEFAULT_STV_SERVER;
    const url = `https://${safeServer}/`;
    const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
        },
        body: "sajax=trans&content=" + encodeURIComponent(content)
    }, NOVEL_TIMEOUT_MS);
    if (!response.ok) {
        throw new Error(`Novel server HTTP ${response.status}`);
    }
    return await response.text();
}

// Context Menu Setup
function initializeContextMenus() {
    const menuItems = [
        {
            id: CONTEXT_MENU_IDS.COPY_ORIGINAL,
            title: "Sao chép văn bản gốc",
            contexts: ["all"]
        },
        {
            id: CONTEXT_MENU_IDS.ADD_NAME,
            title: "Thêm name",
            contexts: ["all"]
        },
        {
            id: CONTEXT_MENU_IDS.TRANSLATE_IMAGE,
            title: "Dịch hình ảnh này",
            contexts: ["image"]
        }
    ];

    menuItems.forEach(item => chrome.contextMenus.create(item, () => void chrome.runtime.lastError));
}

// Context Menu Handlers
const contextMenuHandlers = {
    [CONTEXT_MENU_IDS.COPY_ORIGINAL]: handleCopyOriginalText,
    [CONTEXT_MENU_IDS.ADD_NAME]: handleAddName,
    [CONTEXT_MENU_IDS.TRANSLATE_IMAGE]: handleTranslateImage
};

/**
 * Handles copying original text from selection
 */
function handleCopyOriginalText(info, tab) {
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, "copySelected", { frameId: info.frameId }, (data) => {
        if (chrome.runtime.lastError || !data?.value) return;
        executeScriptInTab(tab.id, copyTextToClipboard, data.value);
    });
}

/**
 * Handles adding names to translation database via inline STV-style modal
 */
function handleAddName(info, tab) {
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, {
        type: "openInlineAddName",
        selectionText: (info && typeof info.selectionText === "string") ? info.selectionText : ""
    }, {
        frameId: info.frameId
    }, () => {
        void chrome.runtime.lastError;
    });
}

/**
 * Handles image translation requests
 */
function handleTranslateImage(info, tab) {
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, {
        type: "translateImage",
        imageUrl: info.srcUrl,
    }, {
        frameId: info.frameId
    }, () => {
        void chrome.runtime.lastError;
    });
}

// Utility Functions
/**
 * Converts string to title case
 * @param {string} str - Input string
 * @returns {string} Title case string
 */
function toTitleCase(str) {
    return str.toLowerCase()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * Copies text to clipboard in the specified tab
 * @param {string} text - Text to copy
 */
function copyTextToClipboard(text) {
    const fallbackCopy = () => {
        const textarea = document.createElement('textarea');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.value = text;
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(fallbackCopy);
    } else {
        fallbackCopy();
    }
}

/**
 * Executes a script in the specified tab
 * @param {number} tabId - Tab ID
 * @param {Function} func - Function to execute
 * @param {*} args - Arguments to pass to the function
 */
function executeScriptInTab(tabId, func, args) {
    chrome.scripting.executeScript({
        target: { tabId },
        function: func,
        args: [args]
    });
}

// Translation Message Handler
chrome.runtime.onMessage.addListener((message, sender, callback) => {
    switch (message?.type) {
        case 'translateStandardBatch':
            handleStandardBatchTranslate(message.texts)
                .then(translations => callback({ ok: true, translations }))
                .catch(err => callback({ ok: false, error: err?.message || "Translation failed" }));
            return true;

        case 'translateNovelText':
            handleNovelTranslate(message.content, message.server)
                .then(text => callback({ ok: true, text }))
                .catch(err => callback({ ok: false, error: err?.message || "Novel translation failed" }));
            return true;

        case 'detectNovelSite': {
            const targetUrl = message.url || sender?.tab?.url || "";
            callback({
                isNovel: isNovelSiteUrl(targetUrl),
                ...getNameScopeInfo(targetUrl)
            });
            return false;
        }

        case 'getNameScope': {
            const targetUrl = message.url || sender?.tab?.url || "";
            callback(getNameScopeInfo(targetUrl));
            return false;
        }

        case 'getCacheStats':
            getIdbCacheCount()
                .then(l2Count => callback({ ok: true, l1Count: standardTranslationCache.size, l2Count }))
                .catch(() => callback({ ok: true, l1Count: standardTranslationCache.size, l2Count: 0 }));
            return true;

        case 'clearTranslationCache':
            clearAllStandardCache()
                .then(() => callback({ ok: true }))
                .catch(() => callback({ ok: false }));
            return true;

        case 'exportTranslationCache':
            exportAllStandardCache()
                .then(data => callback({ ok: true, data }))
                .catch(err => callback({ ok: false, error: err?.message || "Export failed" }));
            return true;

        case 'importTranslationCache':
            importStandardCache(message.payload, Boolean(message.replaceExisting))
                .then(stats => callback({ ok: true, ...stats }))
                .catch(err => callback({ ok: false, error: err?.message || "Import failed" }));
            return true;
    }
});

// Event Listeners
chrome.contextMenus.onClicked.addListener((info, tab) => {
    const handler = contextMenuHandlers[info.menuItemId];
    if (handler) {
        handler(info, tab);
    }
});

chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.removeAll(() => {
        void chrome.runtime.lastError;
        initializeContextMenus();
    });
});