/**
 * Резервная копия настроек: импорт и экспорт исключенных тегов и
 * CSS-токенов экспертного редактора в JSON-файл.
 *
 * В браузере файл скачивается ссылкой и выбирается через <input type="file">.
 * В APK используется мост window.R34Backup (системный выбор файла).
 */
import { showToast } from '../utils/toast.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';
import { getSavedExcludedTags, saveSavedExcludedTags } from '../init/initServerSync.js';
import {
    applyThemeSettings,
    applyAdaptiveText,
    syncScrollbarStyles
} from '../theme/themeManager.js?v=2.0.1';
import { getExpertStylesEditor } from '../features/expertStylesEditor.js?v=1.0.1';

let pendingBackup = null;
let getTagSearch = () => null;
let getGalleryController = () => null;

window.r34BackupResult = (id, result) => {
    if (pendingBackup && pendingBackup.id === id) {
        pendingBackup.finish(result || { ok: false, error: 'empty' });
    }
};

function callBackupBridge(invoke) {
    return new Promise((resolve) => {
        const id = 'r34b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        let settled = false;
        let waiter = null;
        const timer = setTimeout(() => {
            if (waiter) waiter.finish({ ok: false, error: 'timeout' });
        }, 180000);
        waiter = {
            id,
            finish(result) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (pendingBackup === waiter) pendingBackup = null;
                resolve(result);
            }
        };
        pendingBackup = waiter;
        try {
            const started = invoke(id);
            if (!started) waiter.finish({ ok: false, error: 'busy' });
        } catch (error) {
            console.error('[backup] bridge error:', error);
            waiter.finish({ ok: false, error: 'fail' });
        }
    });
}

function hasAndroidBackupBridge() {
    return Boolean(window.R34Backup
        && typeof window.R34Backup.openFile === 'function'
        && typeof window.R34Backup.saveFile === 'function');
}

function dateStamp() {
    return new Date().toISOString().slice(0, 10);
}

async function saveTextFile(filename, mime, content) {
    if (hasAndroidBackupBridge()) {
        const result = await callBackupBridge((id) =>
            window.R34Backup.saveFile(id, filename, mime, content));
        if (!result.ok) {
            if (result.error !== 'cancelled') showToast('Не удалось сохранить файл', 'error');
            return false;
        }
        showToast('Файл сохранён', 'success');
        return true;
    }
    try {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        showToast('Файл скачан', 'success');
        return true;
    } catch (error) {
        console.error('[backup] save failed:', error);
        showToast('Не удалось скачать файл', 'error');
        return false;
    }
}

async function pickTextFile() {
    if (hasAndroidBackupBridge()) {
        const result = await callBackupBridge((id) => window.R34Backup.openFile(id));
        if (!result.ok) {
            if (result.error !== 'cancelled') showToast('Не удалось открыть файл', 'error');
            return null;
        }
        return result.content || '';
    }
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json,text/plain';
        input.hidden = true;
        document.body.appendChild(input);
        const cleanup = () => input.remove();
        input.addEventListener('change', async () => {
            const file = input.files && input.files[0];
            if (!file) {
                cleanup();
                resolve(null);
                return;
            }
            try {
                const text = await file.text();
                cleanup();
                resolve(text);
            } catch (error) {
                cleanup();
                showToast('Не удалось прочитать файл', 'error');
                resolve(null);
            }
        }, { once: true });
        input.addEventListener('cancel', () => {
            cleanup();
            resolve(null);
        }, { once: true });
        input.click();
    });
}

function parseJsonFile(text) {
    try {
        return JSON.parse(text);
    } catch (error) {
        showToast('Не удалось прочитать файл: ошибка JSON', 'error');
        return null;
    }
}

function collectExcludedTagsForExport() {
    const saved = getSavedExcludedTags();
    if (Array.isArray(saved) && saved.length > 0) return saved.slice();
    try {
        const raw = JSON.parse(localStorage.getItem('r34_excluded_tags') || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch (error) {
        return [];
    }
}

function extractExcludedTags(data) {
    let list = null;
    if (Array.isArray(data)) list = data;
    else if (data && typeof data === 'object') list = data.tags || data.excluded_tags || null;
    if (!Array.isArray(list)) return null;
    const seen = new Set();
    const tags = [];
    for (const item of list) {
        const tag = String(item == null ? '' : item).trim();
        if (!tag) continue;
        const low = tag.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        tags.push(tag);
    }
    return tags;
}

async function exportExcludedTags() {
    const tags = collectExcludedTagsForExport();
    const payload = {
        app: 'rule34-gallery',
        type: 'excluded_tags',
        version: 1,
        exportedAt: new Date().toISOString(),
        tags
    };
    await saveTextFile(
        `r34-excluded-tags-${dateStamp()}.json`,
        'application/json',
        JSON.stringify(payload, null, 2)
    );
}

async function importExcludedTagsFromText(text) {
    if (!text) return;
    const data = parseJsonFile(text);
    if (data === null) return;
    const tags = extractExcludedTags(data);
    if (!tags) {
        showToast('В файле нет списка исключенных тегов', 'error');
        return;
    }
    const currentCount = collectExcludedTagsForExport().length;
    const confirmed = await showConfirmModal(
        'Импорт исключенных тегов',
        `Заменить текущий список исключенных тегов (${currentCount}) на список из файла (${tags.length})?`
    );
    if (!confirmed) return;
    try {
        await saveSavedExcludedTags(tags);
        const tagSearch = getTagSearch();
        if (tagSearch && Array.isArray(tagSearch.activeTags)) {
            const excludedLow = new Set(tags.map(t => t.toLowerCase()));
            tagSearch.activeTags = tagSearch.activeTags.filter(t =>
                t.active && !excludedLow.has(String(t.value || '').toLowerCase()));
            tags.forEach(tag => {
                if (!tagSearch.activeTags.some(t => t.value === tag)) {
                    tagSearch.activeTags.push({ value: tag, active: false });
                }
            });
            if (typeof tagSearch.updateActiveTagsDisplay === 'function') {
                tagSearch.updateActiveTagsDisplay();
            }
            const controller = getGalleryController();
            if (controller && typeof controller.resetAndLoad === 'function'
                && typeof tagSearch.getTagsQuery === 'function') {
                controller.resetAndLoad(tagSearch.getTagsQuery());
            }
        }
        showToast(`Импортировано исключенных тегов: ${tags.length}`, 'success');
    } catch (error) {
        console.error('[backup] excluded tags import failed:', error);
        showToast('Не удалось сохранить исключенные теги', 'error');
    }
}

function collectExpertVars() {
    const vars = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('r34_expert_')) continue;
        const name = key.slice('r34_expert_'.length);
        if (!/^--[A-Za-z0-9_-]+$/.test(name)) continue;
        vars[name] = localStorage.getItem(key) || '';
    }
    return vars;
}

function extractExpertVars(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    let source = data.vars || data.css_vars || data.expert_css || null;
    if (!source && Object.keys(data).some(k => k.startsWith('--'))) source = data;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
    const vars = {};
    for (const [rawKey, rawValue] of Object.entries(source)) {
        let name = String(rawKey || '').trim();
        if (name.startsWith('r34_expert_')) name = name.slice('r34_expert_'.length);
        if (!/^--[A-Za-z0-9_-]+$/.test(name)) continue;
        if (rawValue === null || rawValue === undefined) continue;
        const value = String(rawValue).trim();
        if (!value || value.length > 500) continue;
        vars[name] = value;
    }
    return vars;
}

async function exportExpertCss() {
    const vars = collectExpertVars();
    const payload = {
        app: 'rule34-gallery',
        type: 'expert_css',
        version: 1,
        exportedAt: new Date().toISOString(),
        vars
    };
    await saveTextFile(
        `r34-expert-css-${dateStamp()}.json`,
        'application/json',
        JSON.stringify(payload, null, 2)
    );
}

function applyImportedExpertVars(vars) {
    applyThemeSettings();
    for (const [name, value] of Object.entries(vars)) {
        document.documentElement.style.setProperty(name, value);
        applyAdaptiveText(name, value);
    }
    syncScrollbarStyles();
    const editor = getExpertStylesEditor();
    if (editor && typeof editor.renderEditor === 'function') {
        editor.renderEditor();
    }
}

async function importExpertCssFromText(text) {
    if (!text) return;
    const data = parseJsonFile(text);
    if (data === null) return;
    const vars = extractExpertVars(data);
    if (!vars) {
        showToast('В файле нет CSS-токенов экспертного редактора', 'error');
        return;
    }
    const incomingCount = Object.keys(vars).length;
    const confirmed = await showConfirmModal(
        'Импорт CSS экспертного редактора',
        `Заменить текущие CSS-токены экспертного редактора (${Object.keys(collectExpertVars()).length}) на токены из файла (${incomingCount})?`
    );
    if (!confirmed) return;
    try {
        const oldKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('r34_expert_')) oldKeys.push(key);
        }
        oldKeys.forEach(key => localStorage.removeItem(key));
        for (const [name, value] of Object.entries(vars)) {
            localStorage.setItem('r34_expert_' + name, value);
        }
        applyImportedExpertVars(vars);
        showToast(`Импортировано CSS-токенов: ${incomingCount}`, 'success');
    } catch (error) {
        console.error('[backup] expert css import failed:', error);
        showToast('Не удалось применить CSS-токены', 'error');
    }
}

export function initBackupSettings({ getTagSearch: tagSearchProvider, getGalleryController: galleryControllerProvider } = {}) {
    if (typeof tagSearchProvider === 'function') getTagSearch = tagSearchProvider;
    if (typeof galleryControllerProvider === 'function') getGalleryController = galleryControllerProvider;
    const exportTagsBtn = document.getElementById('settingsExportExcludedTagsBtn');
    const importTagsBtn = document.getElementById('settingsImportExcludedTagsBtn');
    const exportCssBtn = document.getElementById('settingsExportExpertCssBtn');
    const importCssBtn = document.getElementById('settingsImportExpertCssBtn');

    if (exportTagsBtn) {
        exportTagsBtn.addEventListener('click', () => { exportExcludedTags(); });
    }
    if (importTagsBtn) {
        importTagsBtn.addEventListener('click', async () => {
            const text = await pickTextFile();
            if (text !== null) await importExcludedTagsFromText(text);
        });
    }
    if (exportCssBtn) {
        exportCssBtn.addEventListener('click', () => { exportExpertCss(); });
    }
    if (importCssBtn) {
        importCssBtn.addEventListener('click', async () => {
            const text = await pickTextFile();
            if (text !== null) await importExpertCssFromText(text);
        });
    }
}
