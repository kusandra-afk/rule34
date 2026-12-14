// Скачивание медиа из галереи.
//
// Ссылка идёт через собственный /proxy: файлы лежат на api-cdn.rule34.xxx, а
// браузер игнорирует атрибут download для чужого origin — вместо сохранения
// открылась бы вкладка с картинкой. Через прокси адрес свой, download
// работает, а сервер стримит файл, не держа его целиком в памяти.
//
// Кнопка при этом показывает ход дела:
//   1) «подготовка» — по краю кнопки бежит контур;
//   2) «загрузка» — контур и заливка растут по процентам;
//   3) в конце — галочка и вспышка.
//
// В APK проценты настоящие: скачивает DownloadManager, а страница спрашивает
// у оболочки, сколько байт уже получено (мост window.R34Download).
// В браузере файл читается через fetch по частям и сохраняется как blob.

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 350;

function buildDownloadName(post) {
    const cleanUrl = String((post && post.file_url) || '').split('?')[0];
    const match = cleanUrl.match(/\.[a-z0-9]{2,5}$/i);
    const ext = match ? match[0] : '.jpg';
    return `rule34_${post.id}${ext}`;
}

function proxyUrl(post) {
    return `/proxy?url=${encodeURIComponent(post.file_url)}`;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Обычная ссылка: так работало до появления прогресса. Нужна как запасной
// путь, если оболочка или сервер не дали скачать по-новому.
function legacyDownload(post) {
    const link = document.createElement('a');
    link.href = proxyUrl(post);
    link.download = buildDownloadName(post);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
}

// Кольцо вокруг кнопки.
//
// Размер не угадываем: берём настоящий прямоугольник кнопки на экране и
// рисуем кольцо точно по нему. Кольцо живёт в body с position: fixed, поэтому
// его не режет overflow кнопки и не сдвигает вложенность. При прокрутке и
// повороте экрана положение пересчитывается — кольцо всегда по центру кнопки.
const SVG_NS = 'http://www.w3.org/2000/svg';
// Толщина линии. Половина уходит наружу, половина внутрь: рамка ровно по краю.
const RING_STROKE = 3.5;
const RING_PAD = RING_STROKE / 2;

function ringRect(btn) {
    const rect = btn.getBoundingClientRect();
    const style = getComputedStyle(btn);
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    return {
        left: rect.left,
        top: rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
        radius: Math.min(radius, Math.min(rect.width, rect.height) / 2)
    };
}

function ensureRing(btn) {
    if (btn._dlRing) return btn._dlRing.bar;

    const first = ringRect(btn);
    const pad = RING_PAD;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'r34-dl-ring');
    svg.setAttribute('viewBox', `0 0 ${first.width + pad * 2} ${first.height + pad * 2}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const makeRect = (cls) => {
        const el = document.createElementNS(SVG_NS, 'rect');
        el.setAttribute('class', cls);
        el.setAttribute('x', String(pad));
        el.setAttribute('y', String(pad));
        el.setAttribute('width', String(first.width));
        el.setAttribute('height', String(first.height));
        el.setAttribute('rx', String(first.radius));
        return el;
    };

    const track = makeRect('r34-dl-ring-track');
    const bar = makeRect('r34-dl-ring-bar');
    // Длина пути = 100, поэтому проценты считаются в лоб.
    bar.setAttribute('pathLength', '100');
    bar.setAttribute('stroke-dasharray', '25 75');

    svg.appendChild(track);
    svg.appendChild(bar);
    document.body.appendChild(svg);

    const place = () => {
        if (!svg.isConnected) return;
        const now = ringRect(btn);
        svg.style.left = `${now.left - pad}px`;
        svg.style.top = `${now.top - pad}px`;
        svg.style.width = `${now.width + pad * 2}px`;
        svg.style.height = `${now.height + pad * 2}px`;
    };

    let frame = 0;
    const schedule = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            place();
        });
    };

    place();
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);

    btn._dlRing = {
        svg,
        bar,
        remove() {
            window.removeEventListener('scroll', schedule, true);
            window.removeEventListener('resize', schedule);
            if (frame) cancelAnimationFrame(frame);
            svg.remove();
            delete btn._dlRing;
        }
    };
    return bar;
}

function setProgress(btn, percent) {
    const value = Math.max(0, Math.min(100, percent));
    if (btn._dlRing) {
        btn._dlRing.bar.setAttribute('stroke-dasharray', `${value.toFixed(1)} 100`);
    }
}

const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"'
    + ' stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';

function rememberIcon(btn) {
    if (!btn.dataset.dlIcon) {
        btn.dataset.dlIcon = btn.innerHTML;
    }
}

function resetButton(btn) {
    delete btn.dataset.downloading;
    btn.classList.remove('is-preparing', 'is-progress', 'is-done', 'is-failed');
    btn.removeAttribute('aria-busy');
    if (btn._dlRing) {
        btn._dlRing.remove();
    }
    if (btn.dataset.dlIcon) {
        btn.innerHTML = btn.dataset.dlIcon;
    }
}

function finishDone(btn) {
    rememberIcon(btn);
    setProgress(btn, 100);
    btn.classList.remove('is-preparing', 'is-progress');
    btn.classList.add('is-done');
    btn.removeAttribute('aria-busy');
    // Меняем только иконку: кольцо живёт отдельно, его не трогаем.
    const icon = btn.querySelector(':scope > svg');
    if (icon) icon.remove();
    btn.insertAdjacentHTML('afterbegin', CHECK_ICON);
    setTimeout(() => resetButton(btn), 1700);
}

function finishFailed(btn) {
    btn.classList.remove('is-preparing', 'is-progress');
    btn.classList.add('is-failed');
    setTimeout(() => resetButton(btn), 1700);
}

async function downloadWithBridge(post, btn, bridge) {
    const name = buildDownloadName(post);
    let id = 0;
    try {
        id = Number(bridge.start(proxyUrl(post), name));
    } catch (error) {
        id = 0;
    }
    if (!id || id < 0) {
        // Оболочка не смогла начать: пусть скачает обычной ссылкой.
        resetButton(btn);
        legacyDownload(post);
        return;
    }

    // Кольцо остаётся в режиме ожидания, пока не придут первые байты:
    // у DownloadManager статус «в очереди» может длиться секундами, и
    // пустой прогресс выглядел бы как «ничего не происходит».
    const started = Date.now();
    while (true) {
        await sleep(POLL_MS);
        let data = null;
        try {
            data = JSON.parse(bridge.status(id));
        } catch (error) {
            data = null;
        }
        if (data) {
            if (data.total > 0) {
                if (!btn.classList.contains('is-progress')) {
                    btn.classList.remove('is-preparing');
                    btn.classList.add('is-progress');
                    ensureRing(btn);
                }
                setProgress(btn, (data.done / data.total) * 100);
            }
            if (data.state === 'done') {
                finishDone(btn);
                return;
            }
            if (data.state === 'failed') {
                finishFailed(btn);
                return;
            }
        }
        if (Date.now() - started > DOWNLOAD_TIMEOUT_MS) {
            finishFailed(btn);
            return;
        }
    }
}

async function downloadWithFetch(post, btn) {
    let response;
    try {
        response = await fetch(proxyUrl(post));
    } catch (error) {
        response = null;
    }
    if (!response || !response.ok || !response.body) {
        resetButton(btn);
        legacyDownload(post);
        return;
    }

    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (!btn.classList.contains('is-progress')) {
            btn.classList.remove('is-preparing');
            btn.classList.add('is-progress');
        }
        // Без content-length процент неизвестен: остаётся бегущий контур.
        if (total > 0) {
            setProgress(btn, Math.min(99, (received / total) * 100));
        }
    }

    const blob = new Blob(chunks, {
        type: response.headers.get('content-type') || 'application/octet-stream'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildDownloadName(post);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    finishDone(btn);
}

export function downloadMedia(post, btn) {
    if (!post || !post.file_url) return false;

    if (!btn) {
        legacyDownload(post);
        return true;
    }
    if (btn.dataset.downloading === '1') {
        return false;
    }

    btn.dataset.downloading = '1';
    rememberIcon(btn);
    btn.classList.add('r34-dl-btn', 'is-preparing');
    btn.setAttribute('aria-busy', 'true');
    // Кольцо сразу, ещё до первого байта: видно, что нажатие сработало.
    ensureRing(btn);

    const bridge = window.R34Download;
    const job = (bridge && typeof bridge.start === 'function' && typeof bridge.status === 'function')
        ? downloadWithBridge(post, btn, bridge)
        : downloadWithFetch(post, btn);

    job.catch((error) => {
        console.error('[download] error:', error);
        resetButton(btn);
    });

    return true;
}
