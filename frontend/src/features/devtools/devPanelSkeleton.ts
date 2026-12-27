import type { DevPanelNodes } from './devPanelTypes';

const buildSelfTestRow = (): HTMLDivElement => {
        const box = document.createElement('div');
        box.className = 'r34-dev-selftest';
        box.hidden = true;
        return box;
};

export function buildDevPanelSkeleton(el: HTMLElement, tr: (text: string) => string): DevPanelNodes {

        const row = (label: string) => {
            const wrap = document.createElement('div');
            wrap.className = 'r34-dev-row';
            const name = document.createElement('span');
            name.className = 'r34-dev-row-label';
            name.textContent = tr(label);
            const value = document.createElement('span');
            value.className = 'r34-dev-row-value';
            value.textContent = '—';
            wrap.append(name, value);
            return { wrap, value };
        };

        const group = (title: string, tabGroup?: string) => {
            const box = document.createElement('div');
            box.className = 'r34-dev-group';
            if (tabGroup) box.setAttribute('data-dev-group', tabGroup);
            const head = document.createElement('div');
            head.className = 'r34-dev-group-title';
            head.textContent = tr(title);
            box.appendChild(head);
            return box;
        };

        el.textContent = '';

        const head = document.createElement('div');
        head.className = 'r34-dev-head';
        head.innerHTML = `
            <span class="r34-dev-title">DEV</span>
            <span class="r34-dev-subtitle"></span>
            <span class="r34-dev-dot"></span>
            <button type="button" class="r34-dev-btn r34-dev-btn--collapse" aria-label="Свернуть">–</button>
            <button type="button" class="r34-dev-btn r34-dev-btn--close" aria-label="Скрыть">×</button>
        `;

        const tabs = document.createElement('div');
        tabs.className = 'r34-dev-tabs';
        tabs.setAttribute('role', 'tablist');
        tabs.innerHTML = `
            <button type="button" role="tab" class="r34-dev-tab is-active" data-dev-tab="metrics" aria-selected="true">${tr('Метрики')}</button>
            <button type="button" role="tab" class="r34-dev-tab" data-dev-tab="network" aria-selected="false">${tr('Сеть')}</button>
            <button type="button" role="tab" class="r34-dev-tab" data-dev-tab="logs" aria-selected="false">${tr('Тесты/Лог')}</button>
        `;

        const body = document.createElement('div');
        body.className = 'r34-dev-body';

        const frames = group('Кадры', 'metrics');
        const fps = row('FPS');
        const frame = row('Кадр');
        const jank = row('Просадки');
        frames.append(fps.wrap, frame.wrap, jank.wrap);

        const memory = group('Память и DOM', 'metrics');
        const ram = row('Память');
        const dom = row('DOM');
        memory.append(ram.wrap, dom.wrap);

        const gallery = group('Лента', 'metrics');
        const mode = row('Режим');
        const cards = row('Карточек');
        const rendered = row('Отрисовано');
        const videos = row('Видео');
        const cols = row('Колонки');
        const preload = row('Предзагрузка');
        gallery.append(mode.wrap, cards.wrap, rendered.wrap, videos.wrap, cols.wrap, preload.wrap);

        const network = group('Сеть', 'network');
        const reqs = row('Запросов');
        const failed = row('Ошибок');
        const codes = row('Коды');
        const rate = row('429');
        const avg = row('Среднее');
        const last = row('Последний');
        network.append(reqs.wrap, failed.wrap, codes.wrap, rate.wrap, avg.wrap, last.wrap);

        const requests = group('Запросы', 'network');
        const requestLog = document.createElement('ul');
        requestLog.className = 'r34-dev-log';
        requests.appendChild(requestLog);

        const errors = group('Журнал', 'logs');
        const log = document.createElement('ul');
        log.className = 'r34-dev-log';
        errors.appendChild(log);

        const selfTestRow = buildSelfTestRow();
        selfTestRow.setAttribute('data-dev-group', 'logs');

        body.append(frames, memory, gallery, network, requests, errors, selfTestRow);

        const tools = document.createElement('div');
        tools.className = 'r34-dev-tools';
        tools.innerHTML = `
            <div class="r34-dev-tools-secondary">
                <button type="button" class="r34-dev-action" data-action="copy">${tr('Копировать')}</button>
                <button type="button" class="r34-dev-action" data-action="json">JSON</button>
                <button type="button" class="r34-dev-action" data-action="test">${tr('Тест')}</button>
                <button type="button" class="r34-dev-action" data-action="deep">${tr('Глубокий тест')}</button>
            </div>
            <div class="r34-dev-tools-divider" aria-hidden="true"></div>
            <button type="button" class="r34-dev-action r34-dev-action--primary" data-action="reload">${tr('Перезагрузить')}</button>
        `;

        el.append(head, tabs, body, tools);

        return {
            head,
            tabs,
            body,
            log,
            tabButtons: Array.from(tabs.querySelectorAll<HTMLButtonElement>('.r34-dev-tab')),
            subtitle: head.querySelector<HTMLSpanElement>('.r34-dev-subtitle'),
            collapseBtn: head.querySelector<HTMLButtonElement>('.r34-dev-btn--collapse'),
            closeBtn: head.querySelector<HTMLButtonElement>('.r34-dev-btn--close'),
            fps: fps.value,
            frame: frame.value,
            jank: jank.value,
            ram: ram.value,
            dom: dom.value,
            mode: mode.value,
            cards: cards.value,
            rendered: rendered.value,
            videos: videos.value,
            cols: cols.value,
            preload: preload.value,
            reqs: reqs.value,
            failed: failed.value,
            avg: avg.value,
            last: last.value,
            codes: codes.value,
            rate: rate.value,
            requestLog,
            selfTest: selfTestRow
        };
}
