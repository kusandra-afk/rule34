/**
 * Expert CSS Variables Editor & Adaptive Contrast Engine
 */

import { icon } from '../icons.js';
import { setRangeGradient } from '../utils.js';
import { copyText } from '../clipboard.js';
import { recalculateAllAdaptiveText } from '../theme/adaptiveText.js';
import { syncScrollbarStyles } from '../theme/themeManager.js?v=2.0.1';

// Акцентная тройка управляется из одного места (settingsAccent / r34_theme_accent),
// а --accent-alt и --accent-glow выводятся из основного цвета. Поэтому пресеты
// ниже задают только сам акцент, иначе ручной цвет и пресеты конфликтовали.

const applyAccentColor = (value) => {
    if (typeof window.setAccent === 'function') {
        window.setAccent(value);
    }
};

const defaultVariables = {
    '--accent': {
        val: '#ff3b6b',
        desc: 'Главный акцентный цвет',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Основной акцент сайта</div>Главный цвет интерфейса. Влияет на активные кнопки, обводки элементов, переключатели вкладок и индикаторы.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>#ff3b6b</code>, <code>#6366f1</code>, <code>#10b981</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><button type="button" class="expert-hover-demo expert-hover-demo--scale" style="background:var(--accent); color:var(--btn-primary-color, #fff); border:none; padding:8px 20px; border-radius:var(--button-radius, 8px); font-weight:bold; font-size:0.75rem; box-shadow:0 4px 14px var(--accent-glow); cursor:pointer; transition:all 0.3s;">Текст адаптируется</button></div>'
    },
    '--btn-primary-bg': {
        val: 'var(--accent)',
        desc: 'Фон главных кнопок',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Фон основных кнопок</div>Цвет заливки главных кнопок интерфейса. Может быть цветом или градиентом.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>var(--accent)</code>, <code>#fff</code>, <code>linear-gradient(...)</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><button type="button" style="background:var(--btn-primary-bg); color:var(--btn-primary-color, #fff); border:none; padding:10px 24px; border-radius:var(--button-radius, 12px); font-weight:bold; font-size:0.75rem; cursor:pointer; transition:all 0.3s;">Авто-контраст текста</button></div>'
    },
    '--btn-secondary-bg': {
        val: 'var(--glass-bg-strong)',
        desc: 'Фон вторичных кнопок',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Фон вторичных кнопок</div>Фоновый цвет для второстепенных кнопок и элементов управления.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>var(--glass-bg-strong)</code>, <code>rgba(255,255,255,0.05)</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><button type="button" style="background:var(--btn-secondary-bg); color:var(--btn-secondary-color, var(--light)); border:1px solid var(--glass-border); padding:10px 24px; border-radius:var(--button-radius, 12px); font-weight:bold; font-size:0.75rem; cursor:pointer;">Вторичный текст</button></div>'
    },
    '--button-radius': {
        val: '8px',
        desc: 'Скругление углов кнопок',
        help: '<div class="expert-help-title">' + icon('roundedCorner', { size: 16 }) + ' Скругление кнопок</div>Радиус скругления углов всех кнопок в приложении.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>0px</code> (квадратные), <code>8px</code> (умеренные), <code>24px</code> (круглые)<br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><button type="button" style="padding:10px 20px; background:var(--accent); color:#fff; border:none; border-radius:var(--button-radius); font-size:0.7rem; font-weight:bold; transition:border-radius 0.3s;">Кнопка</button></div>'
    },
    '--input-radius': {
        val: '8px',
        desc: 'Скругление полей ввода',
        help: '<div class="expert-help-title">' + icon('roundedCorner', { size: 16 }) + ' Скругление инпутов</div>Радиус скругления углов полей поиска и числовых полей в настройках.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>0px</code>, <code>8px</code>, <code>12px</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><input type="text" readonly value="Поле ввода..." style="padding:8px 12px; background:var(--glass-bg); color:#fff; border:1px solid var(--glass-border); border-radius:var(--input-radius); font-size:0.7rem; outline:none; transition:border-radius 0.3s; width:180px;"></div>'
    },
    '--transition-speed': {
        val: '0.2s',
        desc: 'Общая скорость анимаций',
        help: '<div class="expert-help-title">' + icon('zap', { size: 16 }) + ' Скорость анимаций</div>Базовое время всех переходов и плавных изменений в интерфейсе.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>0.1s</code> (быстро), <code>0.3s</code> (плавно), <code>0.6s</code> (медленно)<br><br><b>' + icon('eye', { size: 14 }) + ' Тест скорости:</b><br><div class="expert-help-stage"><button type="button" class="expert-hover-demo expert-hover-demo--speed" style="padding:8px 20px; background:var(--accent); color:#fff; border:none; border-radius:8px; cursor:pointer; transition:all var(--transition-speed, 0.2s) var(--ease);">Наведи или нажми</button></div>'
    },
    '--accent-alt': {
        val: '#ff5e8c',
        desc: 'Дополнительный акцентный цвет (градиенты)',
        help: '<div class="expert-help-title">' + icon('rainbow', { size: 16 }) + ' Дополнительный акцент (Градиенты)</div>Используется в паре с основным акцентом для плавных градиентов на плашках, кнопках и карточках.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>#ff5e8c</code>, <code>#a855f7</code>, <code>#3b82f6</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример градиента:</b><br><div style="margin-top:10px; height:38px; background:linear-gradient(135deg, var(--accent) 0%, var(--accent-alt) 100%); background-size:200% 200%; animation:liveMovingGradient 4s ease infinite; border-radius:8px; display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.75rem; font-weight:bold; letter-spacing:0.5px; box-shadow:0 4px 15px rgba(0,0,0,0.3);">Плавный анимированный градиент</div>'
    },
    '--accent-glow': {
        val: 'rgba(255, 59, 107, 0.4)',
        desc: 'Цвет неонового свечения (тени)',
        help: '<div class="expert-help-title">' + icon('sparkles', { size: 16 }) + ' Неоновое свечение (Тень)</div>Определяет цвет и прозрачность мягкого неонового ореола вокруг акцентных элементов.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>rgba(255, 59, 107, 0.4)</code>, <code>transparent</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живое мерцающее свечение:</b><br><div class="expert-help-stage"><span style="padding:10px 22px; background:var(--accent); color:#fff; border-radius:8px; font-weight:bold; font-size:0.75rem; animation:livePulseGlow 2s infinite ease-in-out;">Живое пульсирующее свечение</span></div>'
    },
    '--dark': {
        val: '#0a0b10',
        desc: 'Тёмный цвет фона карточек и подложек',
        help: '<div class="expert-help-title">' + icon('filledSquare', { size: 16 }) + ' Тёмный фон карточек</div>Основной цвет заливки карточек галереи, подложек и контейнеров.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>#0a0b10</code> (глубокий), <code>#12131a</code> (графит), <code>#181824</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример подложки:</b><br><div style="margin-top:10px; padding:14px; background:var(--dark); border:1px solid rgba(255,255,255,0.1); border-radius:10px; color:var(--light); font-size:0.75rem; text-align:center; box-shadow:0 8px 24px rgba(0,0,0,0.5); transition:background 0.3s;"><div style="font-weight:bold; margin-bottom:4px;">Фон подложки карточки</div><div style="opacity:0.6; font-size:0.7rem;">Заливка адаптируется под тему</div></div>'
    },
    '--light': {
        val: '#f6f7fb',
        desc: 'Светлый цвет текста и иконок',
        help: '<div class="expert-help-title">' + icon('filledCircle', { size: 16 }) + ' Светлый цвет текста</div>Основной цвет заголовков, основного текста и иконок интерфейса.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>#ffffff</code> (белый), <code>#f6f7fb</code> (мягкий), <code>#e2e8f0</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример текста:</b><br><div class="expert-help-stage" style="background:var(--dark);"><span style="color:var(--light); font-size:0.85rem; font-weight:700; letter-spacing:0.3px; transition:color 0.3s;">Заголовок и основные тексты интерфейса</span></div>'
    },
    '--body-bg': {
        val: 'radial-gradient(circle at top center, #1c1828 0%, #0c0d12 100%)',
        desc: 'Глобальный фон всего сайта',
        help: '<div class="expert-help-title">' + icon('galaxy', { size: 16 }) + ' Глобальный фон страницы</div>Заливка главного заднего плана всего сайта. Поддерживает цвета, градиенты и фоновые картинки.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>#0c0d12</code>, <code>radial-gradient(...)</code>, <code>linear-gradient(...)</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой мини-экран:</b><br><div style="margin-top:10px; padding:18px; background:var(--body-bg); border:1px solid rgba(255,255,255,0.15); border-radius:10px; text-align:center; color:var(--light); font-size:0.75rem; box-shadow:inset 0 0 20px rgba(0,0,0,0.5); transition:background 0.3s;"><span style="background:rgba(0,0,0,0.5); backdrop-filter:blur(6px); padding:6px 14px; border-radius:6px; border:1px solid rgba(255,255,255,0.1); font-weight:bold;">Задний фон страницы</span></div>'
    },
    '--modal-bg': {
        val: 'rgba(10, 11, 16, 0.88)',
        desc: 'Фон раскрывающихся окон (модалки)',
        help: '<div class="expert-help-title">' + icon('window', { size: 16 }) + ' Фон модальных окон</div>Заливка всплывающих окон (настройки, просмотр полноэкранных постов, профиль).<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(10, 11, 16, 0.9)</code>, <code>#0e0f15</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живое модальное окно:</b><br><div style="margin-top:10px; padding:18px; background:linear-gradient(135deg, #2b1028, #101c2b); border-radius:10px; position:relative; overflow:hidden;"><div style="position:absolute; width:40px; height:40px; background:var(--accent); border-radius:50%; top:5px; left:20px; filter:blur(10px); animation:liveOrbs 4s ease-in-out infinite;"></div><div style="position:relative; background:var(--modal-bg); border:1px solid rgba(255,255,255,0.12); padding:12px 16px; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; backdrop-filter:blur(8px); box-shadow:0 10px 30px rgba(0,0,0,0.6); transition:background 0.3s;">Всплывающее окно над фоном</div></div>'
    },
    '--error': {
        val: '#ff4b4b',
        desc: 'Цвет ошибок и предупреждений',
        help: '<div class="expert-help-title">' + icon('ban', { size: 16 }) + ' Цвет ошибок и предупреждений</div>Выделение сообщений об ошибках, сбоях сети и неудачных результатах поиска.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>#ff4b4b</code>, <code>#ef4444</code>, <code>#f43f5e</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой сигнал ошибки:</b><br><div style="margin-top:10px; padding:10px 14px; background:rgba(255,75,75,0.08); border:1px solid rgba(255,75,75,0.3); border-radius:8px; display:flex; align-items:center; gap:8px; color:var(--error); font-size:0.75rem; font-weight:bold; transition:color 0.3s;"><span style="font-size:1rem; animation:pulse 1.5s infinite;">' + icon('warning', { size: 16 }) + '</span> <span>Ошибка: Посты по запросу не найдены</span></div>'
    },
    '--success': {
        val: '#30ff97',
        desc: 'Цвет успешных действий',
        help: '<div class="expert-help-title">' + icon('check', { size: 16 }) + ' Цвет успешных действий</div>Используется для подсвечивания активных включающих тегов и успешных операций.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>#30ff97</code>, <code>#10b981</code>, <code>#22c55e</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой успешный статус:</b><br><div style="margin-top:10px; padding:10px 14px; background:rgba(48,255,151,0.08); border:1px solid rgba(48,255,151,0.3); border-radius:8px; display:flex; align-items:center; gap:8px; color:var(--success); font-size:0.75rem; font-weight:bold; transition:color 0.3s;">' + icon('check', { size: 16 }) + ' <span>+ включенный_тег (активно)</span></div>'
    },
    '--tag-bg': {
        val: 'rgba(255, 255, 255, 0.04)',
        desc: 'Фон неактивных тегов (кнопок)',
        help: '<div class="expert-help-title">' + icon('tag', { size: 16 }) + ' Фон неактивных тегов</div>Цвет плашек тегов в поиске, на карточках галереи и в панели подсказок.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.05)</code>, <code>#1d1f2a</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живые теги:</b><br><div class="expert-help-stage" style="background:var(--dark);"><span class="expert-hover-demo expert-hover-demo--tag" style="background:var(--tag-bg); border:1px solid rgba(255,255,255,0.08); color:var(--light); padding:5px 12px; border-radius:6px; font-size:0.72rem; cursor:pointer; transition:all 0.2s;">#solo</span><span class="expert-hover-demo expert-hover-demo--tag" style="background:var(--tag-bg); border:1px solid rgba(255,255,255,0.08); color:var(--light); padding:5px 12px; border-radius:6px; font-size:0.72rem; cursor:pointer; transition:all 0.2s;">#1girl</span></div>'
    },
    '--suggestion-bg': {
        val: 'rgba(18, 19, 26, 0.98)',
        desc: 'Фон списка автодополнения поиска',
        help: '<div class="expert-help-title">' + icon('search', { size: 16 }) + ' Выпадающий список поиска</div>Заливка выпадающего меню автодополнения тегов при вводе в поиск.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(18, 19, 26, 0.98)</code>, <code>#12131a</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живое выпадающее меню:</b><br><div style="margin-top:10px; background:var(--suggestion-bg); border:1px solid rgba(255,255,255,0.12); padding:8px 12px; border-radius:8px; color:var(--light); font-size:0.72rem; box-shadow:0 8px 20px rgba(0,0,0,0.5); transition:background 0.3s;"><div style="padding:6px 8px; border-bottom:1px solid rgba(255,255,255,0.06); font-weight:bold; color:var(--accent); border-radius:4px; cursor:pointer;">' + icon('search', { size: 14 }) + ' 1girl <span style="opacity:0.5; font-weight:normal;">(1 420 000)</span></div><div class="expert-hover-demo expert-hover-demo--suggestion" style="padding:6px 8px; opacity:0.85; border-radius:4px; cursor:pointer;">' + icon('search', { size: 14 }) + ' solo <span style="opacity:0.5;">(980 000)</span></div></div>'
    },
    '--glass': {
        val: 'rgba(18, 19, 26, 0.5)',
        desc: 'Фон "стеклянных" элементов (общий)',
        help: '<div class="expert-help-title">' + icon('glass', { size: 16 }) + ' Эффект матового стекла</div>Используется для стильных полупрозрачных панелей с эффектом размытия фона.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(18, 19, 26, 0.5)</code>, <code>rgba(255, 255, 255, 0.05)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живое анимированное стекло:</b><br><div style="margin-top:10px; padding:20px; background:linear-gradient(135deg, #1c1828, #3b1d3d); border-radius:10px; position:relative; overflow:hidden;"><div style="position:absolute; width:50px; height:50px; background:var(--accent); border-radius:50%; top:10px; left:20px; filter:blur(12px); animation:liveOrbs 3s ease-in-out infinite alternate;"></div><div style="position:relative; background:var(--glass); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px); border:1px solid rgba(255,255,255,0.15); padding:12px; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; transition:background 0.3s;">Матовое стекло над движущимся фоном</div></div>'
    },
    '--glass-bg': {
        val: 'rgba(255, 255, 255, 0.045)',
        desc: 'Фон слабых стеклянных элементов',
        help: '<div class="expert-help-title">' + icon('glass', { size: 16 }) + ' Слабое стекло (Фон)</div>Слабая заливка для элементов интерфейса, например для кнопок-иконок и полей ввода.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.05)</code>, <code>rgba(0, 0, 0, 0.2)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="background:var(--glass-bg); padding:12px; width:100%; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem;">Блок со слабым фоном</div></div>'
    },
    '--glass-bg-strong': {
        val: 'rgba(255, 255, 255, 0.08)',
        desc: 'Фон сильных стеклянных элементов',
        help: '<div class="expert-help-title">' + icon('glass', { size: 16 }) + ' Сильное стекло (Фон)</div>Более плотная заливка для вторичных кнопок и активных элементов меню.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.1)</code>, <code>rgba(0, 0, 0, 0.4)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="background:var(--glass-bg-strong); padding:12px; width:100%; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem;">Блок с сильным фоном</div></div>'
    },
    '--glass-border': {
        val: 'rgba(255, 255, 255, 0.09)',
        desc: 'Рамка стеклянных элементов (слабая)',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Рамка стекла</div>Цвет стандартных рамок для стеклянных карточек, полей ввода и панелей.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.1)</code>, <code>rgba(0, 0, 0, 0.3)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="border:1px solid var(--glass-border); padding:12px; width:100%; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem;">Блок со стандартной рамкой</div></div>'
    },
    '--glass-border-strong': {
        val: 'rgba(255, 255, 255, 0.18)',
        desc: 'Рамка стеклянных элементов (сильная)',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Выраженная рамка стекла</div>Цвет рамок для более выделяющихся элементов (например, модальных окон).<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.2)</code>, <code>rgba(0, 0, 0, 0.5)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="border:1px solid var(--glass-border-strong); padding:12px; width:100%; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem;">Блок с сильной рамкой</div></div>'
    },
    '--header-bg': {
        val: 'rgba(18, 19, 26, 0.45)',
        desc: 'Фоновый цвет верхней шапки',
        help: '<div class="expert-help-title">' + icon('pin', { size: 16 }) + ' Шапка сайта</div>Цвет зафиксированной верхней панели поиска и фильтров.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(18, 19, 26, 0.45)</code>, <code>transparent</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример шапки:</b><br><div style="margin-top:10px; padding:10px 14px; background:var(--header-bg); border:1px solid rgba(255,255,255,0.1); border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; transition:background 0.3s;">Закрепленная панель навигации</div>'
    },
    '--header-backdrop-filter': {
        val: 'blur(24px) saturate(1.2)',
        desc: 'Эффект фильтрации под шапкой (размытие)',
        help: '<div class="expert-help-title">' + icon('swirl', { size: 16 }) + ' Размытие под шапкой</div>Эффект размытия контента, который проплывает под закрепленной шапкой при скролле.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>blur(24px) saturate(1.2)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой движущийся текст под фильтром:</b><br><div style="margin-top:10px; height:50px; position:relative; overflow:hidden; border-radius:8px; background:#08090d; border:1px solid rgba(255,255,255,0.08);"><div style="position:absolute; width:100%; top:0; animation:liveScrollContent 5s linear infinite; display:flex; flex-direction:column; gap:6px; padding:6px; color:var(--accent); font-weight:bold; font-size:0.75rem;"><div>• Карточка с артом #1042</div><div>• Текст запроса "cute cat girl"</div><div>• Карточка с артом #1043</div><div>• Текст запроса "genshin impact"</div></div><div style="position:absolute; inset:0; background:rgba(18, 19, 26, 0.4); backdrop-filter:var(--header-backdrop-filter); -webkit-backdrop-filter:var(--header-backdrop-filter); display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.72rem; font-weight:bold; pointer-events:none; border:1px solid rgba(255,255,255,0.15); border-radius:8px;">Фильтр шапки (Размытие текста снизу)</div></div>'
    },
    '--media-radius': {
        val: '20px',
        desc: 'Скругление углов у карточек и фото',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Скругление карточек и фото</div>Радиус закругления углов у всех обложек, фото и видео в галерее.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0px</code> (квадрат), <code>12px</code> (умеренное), <code>24px</code> (округлое)<br><br><b>' + icon('eye', { size: 16 }) + ' Живой меняющийся угол:</b><br><div class="expert-help-stage"><div style="width:64px; height:64px; background:linear-gradient(135deg, var(--accent), var(--accent-alt)); border-radius:var(--media-radius); display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.7rem; font-weight:bold; box-shadow:0 4px 16px var(--accent-glow); transition:border-radius 0.3s ease;">Card</div></div>'
    },
    '--media-gap': {
        val: '24px',
        desc: 'Отступы между карточками в галерее',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Отступы между карточками</div>Интервал по горизонтали и вертикали между блоками сетки галереи.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>12px</code> (плотно), <code>24px</code> (базово), <code>36px</code> (просторно)<br><br><b>' + icon('eye', { size: 14 }) + ' Живой интерактивный отступ:</b><br><div class="expert-help-stage" style="background:var(--dark); gap:var(--media-gap); transition:gap 0.3s ease;"><div style="width:30px; height:30px; background:var(--accent); border-radius:6px; flex-shrink:0;"></div><div style="width:30px; height:30px; background:var(--accent); border-radius:6px; flex-shrink:0;"></div><div style="width:30px; height:30px; background:var(--accent); border-radius:6px; flex-shrink:0;"></div></div>'
    },
    '--grid-col-width': {
        val: '300px',
        desc: 'Плотность сетки (минимальная ширина карточки)',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Ширина колонок галереи</div>Минимальная ширина карточки. Чем меньше число, тем больше колонок помещается в ряд.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>220px</code> (много мелких), <code>320px</code> (крупные)<br><br><b>' + icon('eye', { size: 16 }) + ' Живая динамическая колонка:</b><br><div style="margin-top:10px; width:var(--grid-col-width); max-width:100%; height:32px; background:linear-gradient(90deg, var(--accent), var(--accent-alt)); border-radius:8px; display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.72rem; font-weight:bold; margin-inline:auto; transition:width 0.3s ease; box-shadow:0 4px 12px rgba(0,0,0,0.3);">Ширина колонки</div>'
    },
    '--site-font': {
        val: "'Inter', -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
        desc: 'Шрифт для всего сайта',
        help: '<div class="expert-help-title">' + icon('type', { size: 16 }) + ' Шрифт интерфейса</div>Системный или кастомный шрифт для всего приложения.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>"Inter", sans-serif</code>, <code>"Courier New", monospace</code>, <code>"Georgia", serif</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой пример шрифта:</b><br><div class="expert-help-stage" style="background:var(--dark); font-family:var(--site-font); color:var(--light); font-size:0.85rem; font-weight:600; transition:font-family 0.2s;">Быстрый коричневый лис прыгает через ленивую собаку</div>'
    },
    '--base-font-size': {
        val: '16px',
        desc: 'Базовый размер шрифта (масштабирование)',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Базовый размер шрифта</div>Масштабирует пропорции текста и интерфейса во всем приложении.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>14px</code> (компактно), <code>16px</code> (стандарт), <code>18px</code> (крупно)<br><br><b>' + icon('eye', { size: 14 }) + ' Живой масштабируемый текст:</b><br><div class="expert-help-stage" style="background:var(--dark);"><span style="font-size:var(--base-font-size); color:var(--light); font-weight:600; transition:font-size 0.2s;">Динамический базовый текст</span></div>'
    },
    '--hover-transform': {
        val: 'translateY(-6px)',
        desc: 'Анимация карточки при наведении мыши',
        help: '<div class="expert-help-title">' + icon('wand', { size: 16 }) + ' Анимация при наведении мыши</div>Трансформация карточки при наведении курсора (подъем вверх, увеличение или поворот).<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>translateY(-6px)</code>, <code>scale(1.03)</code>, <code>rotate(2deg)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живая трансформация:</b><br><div class="expert-hover-demo expert-hover-demo--transform" style="margin-top:10px; padding:14px; background:var(--dark); border:1px solid var(--accent); border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; box-shadow:0 6px 20px rgba(0,0,0,0.4); cursor:pointer; transition:transform 0.3s var(--ease);">Наведи или нажми</div>'
    },
    '--hover-border-color': {
        val: 'rgba(255, 59, 107, 0.35)',
        desc: 'Цвет рамки карточки при наведении',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Цвет рамки при наведении</div>Цвет подсветки границ карточки при подведении курсора.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 59, 107, 0.8)</code>, <code>#ff3b6b</code>, <code>#00f0ff</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живая подсветка рамки:</b><br><div class="expert-hover-demo expert-hover-demo--border" style="margin-top:10px; padding:14px; background:var(--dark); border:2px solid transparent; border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; cursor:pointer; transition:border-color 0.3s ease;">Наведи или нажми</div>'
    },
    '--hover-box-shadow': {
        val: '0 15px 40px rgba(255, 59, 107, 0.15), 0 0 0 1px rgba(255, 59, 107, 0.35)',
        desc: 'Тень или свечение карточки при наведении',
        help: '<div class="expert-help-title">' + icon('box', { size: 16 }) + ' Тень карточки при наведении</div>Объем и свечение тени, отбрасываемой карточкой при наведении.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0 15px 40px rgba(255,59,107,0.3)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живая тень карточки:</b><br><div class="expert-hover-demo expert-hover-demo--shadow" style="margin-top:10px; padding:14px; background:var(--dark); border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; cursor:pointer; transition:box-shadow 0.3s ease;">Наведи или нажми</div>'
    },
    '--container-max-width': {
        val: '900px',
        desc: 'Ширина центрального блока поиска',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Ширина поисковой панели</div>Ограничение максимальной ширины блока поиска по центру экрана.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>800px</code>, <code>1000px</code>, <code>100%</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живая ширина поиска:</b><br><div class="expert-help-stage"><div style="width:var(--container-max-width); max-width:100%; height:22px; background:var(--accent); border-radius:6px; display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.65rem; font-weight:bold; transition:width 0.3s ease;">Поисковый блок</div></div>'
    },
    '--gallery-max-width': {
        val: '1400px',
        desc: 'Ширина сетки с картинками',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Максимальная ширина галереи</div>Ограничение растягивания сетки галереи на широкоформатных экранах (4K/QHD).<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>1200px</code>, <code>1600px</code>, <code>100%</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живая ширина сетки:</b><br><div class="expert-help-stage"><div style="width:var(--gallery-max-width); max-width:100%; height:22px; background:linear-gradient(90deg, var(--accent), var(--accent-alt)); border-radius:6px; display:flex; align-items:center; justify-content:center; color:#fff; font-size:0.65rem; font-weight:bold; transition:width 0.3s ease;">Контейнер галереи</div></div>'
    },
    '--card-bg-opacity': {
        val: '0.85',
        desc: 'Непрозрачность подложки под картинкой',
        help: '<div class="expert-help-title">' + icon('eye', { size: 16 }) + ' Непрозрачность карточки</div>Степень прозрачности фона подложки карточек.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0.5</code> (полупрозрачная), <code>1.0</code> (сплошная)<br><br><b>' + icon('eye', { size: 16 }) + ' Живая прозрачность над фоном:</b><br><div style="margin-top:10px; background:repeating-linear-gradient(45deg, #1d1828, #1d1828 10px, #ff3b6b 10px, #ff3b6b 20px); padding:12px; border-radius:8px;"><div style="background: rgb(10 11 16 / var(--card-bg-opacity, 0.85)); padding:12px; border-radius:6px; color:#fff; text-align:center; font-size:0.75rem; font-weight:bold; transition:background 0.3s;">Карточка над контрастным фоном</div></div>'
    },
    '--card-bg-blur': {
        val: '0px',
        desc: 'Эффект размытия фона под карточкой',
        help: '<div class="expert-help-title">' + icon('fog', { size: 16 }) + ' Размытие фона под карточкой</div>Матовый эффект размытия (backdrop-filter) под карточкой.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0px</code>, <code>8px</code>, <code>16px</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живое размытие фона:</b><br><div style="margin-top:10px; padding:16px; background:linear-gradient(135deg, #2b1028, #101c2b); border-radius:10px; position:relative; overflow:hidden;"><div style="position:absolute; width:45px; height:45px; background:#ff3b6b; border-radius:50%; top:8px; left:30px;"></div><div style="position:relative; background:rgba(10,11,16,0.45); backdrop-filter:blur(var(--card-bg-blur, 0px)); -webkit-backdrop-filter:blur(var(--card-bg-blur, 0px)); padding:12px; border-radius:8px; color:#fff; text-align:center; font-size:0.75rem; font-weight:bold; border:1px solid rgba(255,255,255,0.15); transition:backdrop-filter 0.3s;">Матовое размытие над фоновым объектом</div></div>'
    },
    '--card-border-width': {
        val: '1px',
        desc: 'Толщина рамки вокруг карточек',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Толщина рамки карточки</div>Толщина контура вокруг карточки в спокойном состоянии.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0px</code> (без рамки), <code>1px</code> (тонкая), <code>2px</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой контур:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="padding:10px 14px; border:var(--card-border-width) solid var(--accent); border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; font-weight:bold; transition:border-width 0.2s;">Карточка с изменяемой толщиной рамки</div></div>'
    },
    '--card-border-color': {
        val: 'rgba(255, 255, 255, 0.06)',
        desc: 'Цвет рамки вокруг карточек (в покое)',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Цвет рамки карточки</div>Цвет обводки карточек в покое.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255, 255, 255, 0.1)</code>, <code>#333</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой цвет обводки:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="padding:10px 14px; border:2px solid var(--card-border-color); border-radius:8px; text-align:center; color:var(--light); font-size:0.75rem; transition:border-color 0.3s;">Обводка в спокойном состоянии</div></div>'
    },
    '--card-transition-speed': {
        val: '0.3s',
        desc: 'Скорость анимаций карточки',
        help: '<div class="expert-help-title">' + icon('clock', { size: 16 }) + ' Скорость анимаций карточек</div>Время плавного перехода всех эффектов при наведении и клике.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0.15s</code> (быстро), <code>0.3s</code> (базово), <code>0.8s</code> (медленно)<br><br><b>' + icon('eye', { size: 16 }) + ' Живой анимированный тестер скорости:</b><br><div class="expert-help-stage"><div class="expert-hover-demo expert-hover-demo--card-speed" style="display:inline-block; padding:8px 18px; background:var(--accent); color:#fff; border-radius:8px; font-weight:bold; font-size:0.75rem; transition:all var(--card-transition-speed, 0.3s) ease-in-out; cursor:pointer;">Тест плавности (наведи или нажми)</div></div>'
    },
    '--card-tags-display': {
        val: 'flex',
        desc: 'Отображение тегов внутри карточек',
        help: '<div class="expert-help-title">' + icon('tag', { size: 16 }) + ' Показывать теги на карточках</div>Переключение отображения строчки мини-тегов под карточкой.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>flex</code> (показывать), <code>none</code> (скрыть)<br><br><b>' + icon('eye', { size: 16 }) + ' Живой переключатель тегов:</b><br><div class="expert-help-stage" style="background:var(--dark); flex-direction:column;"><div style="font-size:0.7rem; color:rgba(255,255,255,0.65); margin-bottom:6px; text-align:center;">Миниатюра карточки</div><div style="display:var(--card-tags-display, flex); gap:6px; justify-content:center;"><span style="background:var(--tag-bg); padding:3px 8px; border-radius:4px; font-size:10px; color:#fff; border:1px solid rgba(255,255,255,0.1);">#tag_1</span><span style="background:var(--tag-bg); padding:3px 8px; border-radius:4px; font-size:10px; color:#fff; border:1px solid rgba(255,255,255,0.1);">#tag_2</span></div></div>'
    },
    '--tag-font-size': {
        val: '11px',
        desc: 'Размер текста тегов на карточках',
        help: '<div class="expert-help-title">' + icon('type', { size: 16 }) + ' Размер шрифта тегов</div>Размер шрифта плашек тегов на галерейных карточках.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>10px</code>, <code>11px</code>, <code>14px</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой размер шрифта тега:</b><br><div class="expert-help-stage"><span style="background:var(--tag-bg); padding:4px 12px; border-radius:6px; font-size:var(--tag-font-size); color:#fff; border:1px solid rgba(255,255,255,0.15); font-weight:bold; transition:font-size 0.2s;">#размер_тега</span></div>'
    },
    '--scrollbar-width': {
        val: '8px',
        desc: 'Ширина (толщина) полосы прокрутки',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Толщина ползунка скролла</div>Ширина встроенного кастомного скроллбара браузера.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>4px</code> (ультратонкий), <code>8px</code> (базовый), <code>12px</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой скроллбар (попробуйте прокрутить блок справа):</b><br><div class="expert-help-stage"><div style="width:var(--scrollbar-width); height:45px; background:var(--accent); border-radius:4px; box-shadow:0 0 10px var(--accent-glow); transition:width 0.2s;"></div><div class="expert-scrollbar-demo" style="height:45px; width:120px; overflow-y:scroll; background:#08090d; padding:6px; border-radius:6px; font-size:0.65rem; color:#aaa; border:1px solid rgba(255,255,255,0.1);">Строка 1<br>Строка 2<br>Строка 3<br>Строка 4<br>Строка 5</div></div>'
    },
    '--scrollbar-thumb-color': {
        val: 'rgba(255, 255, 255, 0.16)',
        desc: 'Цвет ползунка прокрутки',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Цвет ползунка скролла</div>Цвет бегунка полосы прокрутки.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>rgba(255,255,255,0.2)</code>, <code>var(--accent)</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой цвет скроллбара:</b><br><div class="expert-help-stage"><div style="width:8px; height:45px; background:var(--scrollbar-thumb-color); border-radius:4px; border:1px solid rgba(255,255,255,0.1); transition:background 0.3s;"></div><div class="expert-scrollbar-demo" style="height:45px; width:120px; overflow-y:scroll; background:#08090d; padding:6px; border-radius:6px; font-size:0.65rem; color:#aaa; border:1px solid rgba(255,255,255,0.1);">Прокрутите блок<br>Строка 2<br>Строка 3<br>Строка 4<br>Строка 5</div></div>'
    },
    '--card-shadow': {
        val: '0 8px 24px rgba(0,0,0,0.4)',
        desc: 'Тень карточек',
        help: '<div class="expert-help-title">' + icon('shadow', { size: 16 }) + ' Тень карточек</div>Эффект тени под карточками для создания глубины.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>none</code>, <code>0 4px 12px rgba(0,0,0,0.3)</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage" style="background:var(--dark);"><div style="padding:12px 20px; background:var(--card-bg); border-radius:8px; color:var(--light); font-size:0.75rem; box-shadow:var(--card-shadow); transition:box-shadow 0.3s;">Карточка с тенью</div></div>'
    },
    '--glass-blur': {
        val: '28px',
        desc: 'Сила размытия стекла',
        help: '<div class="expert-help-title">' + icon('blur', { size: 16 }) + ' Сила размытия стекла</div>Интенсивность эффекта размытия для стеклянных элементов (модальные окна, панели).<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>0px</code> (без размытия), <code>10px</code> (умеренное), <code>28px</code> (сильное)<br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div style="margin-top:10px; padding:20px; background:linear-gradient(135deg, #ff3b6b, #9b51e0); border-radius:8px; position:relative; overflow:hidden;"><div style="position:relative; background:rgba(10, 11, 16, 0.4); backdrop-filter:blur(var(--glass-blur, 28px)); -webkit-backdrop-filter:blur(var(--glass-blur, 28px)); padding:12px; border-radius:8px; text-align:center; color:#fff; font-size:0.75rem; font-weight:bold; border:1px solid rgba(255,255,255,0.2); transition:backdrop-filter 0.3s;">Стеклянная панель</div></div>'
    },
    '--gradient-opacity': {
        val: '0.5',
        desc: 'Прозрачность градиентов',
        help: '<div class="expert-help-title">' + icon('palette', { size: 16 }) + ' Прозрачность градиентов</div>Общая прозрачность градиентных фонов и элементов (например, подсветка активных пунктов).<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>0</code> (полностью прозрачно), <code>0.5</code> (полупрозрачно), <code>1</code> (непрозрачно)<br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример:</b><br><div class="expert-help-stage"><div style="width:100%; height:40px; background:linear-gradient(90deg, var(--accent), transparent); opacity:var(--gradient-opacity, 0.5); border-radius:6px; transition:opacity 0.3s;"></div></div>'
    },
    '--btn-primary-backdrop-filter': {
        val: 'none',
        desc: 'Эффект стекла для активных кнопок',
        help: '<div class="expert-help-title">' + icon('glass', { size: 16 }) + ' Эффект матового стекла (Главные кнопки)</div>Применяет эффект размытия к фону за кнопкой. Для работы эффекта фон кнопки (--btn-primary-bg) должен быть полупрозрачным.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>blur(10px)</code>, <code>blur(16px) saturate(1.5)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой эффект стекла:</b><br><div style="margin-top:10px; padding:16px; background:linear-gradient(135deg, #1c1828, #3b1d3d); border-radius:10px; position:relative; overflow:hidden;"><div style="position:absolute; width:50px; height:50px; background:var(--accent); border-radius:50%; top:10px; left:30%; animation:liveOrbs 3s ease-in-out infinite alternate;"></div><div style="position:relative; display:flex; justify-content:center; align-items:center;"><button type="button" style="background:var(--btn-primary-bg, rgba(255,255,255,0.1)); color:var(--btn-primary-color, #fff); border:var(--btn-primary-border, 1px solid rgba(255,255,255,0.2)); backdrop-filter:var(--btn-primary-backdrop-filter, blur(10px)); -webkit-backdrop-filter:var(--btn-primary-backdrop-filter, blur(10px)); padding:10px 24px; border-radius:12px; font-weight:bold; font-size:0.75rem;">Стеклянная кнопка</button></div></div>'
    },
    '--btn-primary-border': {
        val: 'none',
        desc: 'Рамка активных кнопок',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Рамка активных кнопок</div>Позволяет добавить обводку для главных кнопок. Особенно полезно при создании стеклянных элементов.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>none</code>, <code>1px solid rgba(255, 255, 255, 0.2)</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример рамки:</b><br><div class="expert-help-stage"><button type="button" style="background:var(--btn-primary-bg); color:var(--btn-primary-color, #fff); border:var(--btn-primary-border, 1px solid rgba(255, 255, 255, 0.3)); backdrop-filter:var(--btn-primary-backdrop-filter, none); -webkit-backdrop-filter:var(--btn-primary-backdrop-filter, none); padding:10px 24px; border-radius:12px; font-weight:bold; font-size:0.75rem; cursor:pointer;">Кнопка с рамкой</button></div>'
    },
    '--btn-secondary-backdrop-filter': {
        val: 'none',
        desc: 'Эффект стекла для вторичных кнопок',
        help: '<div class="expert-help-title">' + icon('glass', { size: 16 }) + ' Эффект матового стекла (Вторичные)</div>Размытие фона под второстепенными кнопками.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>blur(10px)</code>, <code>blur(20px) saturate(1.2)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой эффект стекла:</b><br><div style="margin-top:10px; padding:16px; background:linear-gradient(135deg, #1c1828, #3b1d3d); border-radius:10px; position:relative; overflow:hidden;"><div style="position:absolute; width:50px; height:50px; background:var(--accent); border-radius:50%; top:10px; left:30%; animation:liveOrbs 3s ease-in-out infinite alternate;"></div><div style="position:relative; display:flex; justify-content:center; align-items:center;"><button type="button" style="background:var(--btn-secondary-bg, rgba(255,255,255,0.05)); color:var(--btn-secondary-color, var(--light)); border:var(--btn-secondary-border, 1px solid rgba(255,255,255,0.1)); backdrop-filter:var(--btn-secondary-backdrop-filter, blur(10px)); -webkit-backdrop-filter:var(--btn-secondary-backdrop-filter, blur(10px)); padding:10px 24px; border-radius:12px; font-weight:bold; font-size:0.75rem;">Вторичное стекло</button></div></div>'
    },
    '--btn-secondary-border': {
        val: '1px solid var(--glass-border)',
        desc: 'Рамка вторичных кнопок',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Рамка вторичных кнопок</div>Обводка второстепенных кнопок. По умолчанию используется системный цвет стеклянных границ.<br><br><b>' + icon('lightbulb', { size: 14 }) + ' Значения:</b> <code>1px solid var(--glass-border)</code>, <code>1px solid rgba(255, 255, 255, 0.2)</code>, <code>none</code><br><br><b>' + icon('eye', { size: 14 }) + ' Живой пример рамки:</b><br><div class="expert-help-stage"><button type="button" style="background:var(--btn-secondary-bg); color:var(--btn-secondary-color, var(--light)); border:var(--btn-secondary-border, 1px solid rgba(255,255,255,0.2)); backdrop-filter:var(--btn-secondary-backdrop-filter, none); -webkit-backdrop-filter:var(--btn-secondary-backdrop-filter, none); padding:10px 24px; border-radius:12px; font-weight:bold; font-size:0.75rem; cursor:pointer;">Кнопка с рамкой</button></div>'
    }
};

const categoryMap = {
    '--accent': 'colors',
    '--btn-primary-bg': 'colors',
    '--btn-secondary-bg': 'colors',
    '--accent-alt': 'colors',
    '--accent-glow': 'colors',
    '--dark': 'colors',
    '--light': 'colors',
    '--body-bg': 'colors',
    '--modal-bg': 'colors',
    '--error': 'colors',
    '--success': 'colors',
    '--tag-bg': 'colors',
    '--suggestion-bg': 'colors',
    '--glass': 'colors',
    '--glass-bg': 'colors',
    '--glass-bg-strong': 'colors',
    '--glass-border': 'colors',
    '--glass-border-strong': 'colors',
    '--header-bg': 'colors',
    '--hover-border-color': 'colors',
    '--scrollbar-thumb-color': 'colors',
    '--btn-primary-border': 'colors',
    '--btn-secondary-border': 'colors',

    '--media-radius': 'layout',
    '--media-gap': 'layout',
    '--grid-col-width': 'layout',
    '--container-max-width': 'layout',
    '--gallery-max-width': 'layout',
    '--button-radius': 'layout',
    '--input-radius': 'layout',
    '--card-bg-opacity': 'layout',
    '--card-bg-blur': 'layout',
    '--card-border-width': 'layout',
    '--card-border-color': 'layout',
    '--card-tags-display': 'layout',

    '--site-font': 'typography',
    '--base-font-size': 'typography',
    '--tag-font-size': 'typography',

    '--transition-speed': 'effects',
    '--header-backdrop-filter': 'effects',
    '--hover-transform': 'effects',
    '--hover-box-shadow': 'effects',
    '--card-transition-speed': 'effects',
    '--card-shadow': 'effects',
    '--glass-blur': 'effects',
    '--gradient-opacity': 'effects',
    '--scrollbar-width': 'effects',
    '--btn-primary-backdrop-filter': 'effects',
    '--btn-secondary-backdrop-filter': 'effects'
};

/**
 * Ползунки для числовых переменных — избавляют от необходимости
 * вводить единицы вручную (особенно на телефоне).
 */
const RANGE_SPECS = {
    '--button-radius': { min: 0, max: 32, step: 1, unit: 'px' },
    '--input-radius': { min: 0, max: 24, step: 1, unit: 'px' },
    '--media-radius': { min: 0, max: 48, step: 1, unit: 'px' },
    '--media-gap': { min: 0, max: 48, step: 1, unit: 'px' },
    '--grid-col-width': { min: 140, max: 600, step: 10, unit: 'px' },
    '--container-max-width': { min: 600, max: 1600, step: 20, unit: 'px' },
    '--gallery-max-width': { min: 800, max: 2200, step: 20, unit: 'px' },
    '--card-bg-opacity': { min: 0.1, max: 1, step: 0.05, unit: '' },
    '--card-bg-blur': { min: 0, max: 32, step: 1, unit: 'px' },
    '--card-border-width': { min: 0, max: 8, step: 1, unit: 'px' },
    '--base-font-size': { min: 12, max: 24, step: 1, unit: 'px' },
    '--tag-font-size': { min: 8, max: 18, step: 1, unit: 'px' },
    '--transition-speed': { min: 0.05, max: 1, step: 0.05, unit: 's' },
    '--card-transition-speed': { min: 0.05, max: 1, step: 0.05, unit: 's' },
    '--glass-blur': { min: 0, max: 48, step: 1, unit: 'px' },
    '--gradient-opacity': { min: 0, max: 1, step: 0.05, unit: '' },
    '--scrollbar-width': { min: 0, max: 16, step: 1, unit: 'px' }
};

/** Цветовые токены, которым подходит визуальная палитра (с поддержкой альфа-канала для полупрозрачных). */
const COLOR_TOKEN_MODE = {
    '--accent': 'hex',
    '--accent-alt': 'hex',
    '--dark': 'hex',
    '--light': 'hex',
    '--error': 'hex',
    '--success': 'hex',
    '--btn-primary-bg': 'rgba',
    '--btn-secondary-bg': 'rgba',
    '--accent-glow': 'rgba',
    '--modal-bg': 'rgba',
    '--tag-bg': 'rgba',
    '--suggestion-bg': 'rgba',
    '--glass': 'rgba',
    '--glass-bg': 'rgba',
    '--glass-bg-strong': 'rgba',
    '--glass-border': 'rgba',
    '--glass-border-strong': 'rgba',
    '--header-bg': 'rgba',
    '--hover-border-color': 'rgba',
    '--scrollbar-thumb-color': 'rgba',
    '--card-border-color': 'rgba'
};

/** Быстрые пресеты-кнопки для сложных строковых переменных. */
const QUICK_CHIPS = {
    '--card-tags-display': [
        { label: 'Показать', val: 'flex' },
        { label: 'Скрыть', val: 'none' }
    ],
    '--site-font': [
        { label: 'Inter', val: "'Inter', -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif" },
        { label: 'Mono', val: "'JetBrains Mono', 'Courier New', monospace" },
        { label: 'Serif', val: "'Georgia', serif" }
    ],
    '--hover-transform': [
        { label: 'Подъём', val: 'translateY(-6px)' },
        { label: 'Зум', val: 'scale(1.03)' },
        { label: 'Нет', val: 'none' }
    ],
    '--header-backdrop-filter': [
        { label: 'Стекло', val: 'blur(24px) saturate(1.2)' },
        { label: 'Мягко', val: 'blur(12px)' },
        { label: 'Нет', val: 'none' }
    ],
    '--btn-primary-backdrop-filter': [
        { label: 'Стекло', val: 'blur(12px) saturate(1.3)' },
        { label: 'Нет', val: 'none' }
    ],
    '--btn-secondary-backdrop-filter': [
        { label: 'Стекло', val: 'blur(12px) saturate(1.2)' },
        { label: 'Нет', val: 'none' }
    ],
    '--card-shadow': [
        { label: 'Стандарт', val: '0 8px 24px rgba(0,0,0,0.4)' },
        { label: 'Мягкая', val: '0 4px 12px rgba(0,0,0,0.22)' },
        { label: 'Нет', val: 'none' }
    ],
    '--btn-primary-border': [
        { label: 'Стекло', val: '1px solid rgba(255, 255, 255, 0.22)' },
        { label: 'Нет', val: 'none' }
    ],
    '--btn-secondary-border': [
        { label: 'Стекло', val: '1px solid var(--glass-border)' },
        { label: 'Яркая', val: '1px solid rgba(255, 255, 255, 0.24)' },
        { label: 'Нет', val: 'none' }
    ]
};

function parseColorString(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const str = raw.trim();
    const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexMatch) {
        let hex = hexMatch[1];
        if (hex.length === 3) {
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
        }
        return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16),
            a: 1,
            isHex: true
        };
    }
    const rgbMatch = str.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbMatch) {
        const clampByte = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
        const a = rgbMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbMatch[4]))) : 1;
        return {
            r: clampByte(rgbMatch[1]),
            g: clampByte(rgbMatch[2]),
            b: clampByte(rgbMatch[3]),
            a: Number.isFinite(a) ? a : 1,
            isHex: false
        };
    }
    return null;
}

function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function formatColorValue(r, g, b, a, preferHex = false) {
    const alpha = Math.round(Math.max(0, Math.min(1, a)) * 100) / 100;
    if (preferHex && alpha >= 1) {
        return rgbToHex(r, g, b);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveColorForPicker(varName, rawVal) {
    const direct = parseColorString(rawVal);
    if (direct) return direct;
    try {
        const computed = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        const parsedComputed = parseColorString(computed);
        if (parsedComputed) return parsedComputed;
    } catch (_) {}
    return { r: 255, g: 59, b: 107, a: 1, isHex: true };
}

function parseNumericToken(rawVal, spec) {
    if (!rawVal || !spec) return null;
    const str = String(rawVal).trim();
    if (spec.unit === 's' && str.endsWith('ms')) {
        const ms = parseFloat(str);
        return Number.isFinite(ms) ? Math.round((ms / 1000) * 100) / 100 : null;
    }
    const re = spec.unit ? new RegExp(`^(-?[\\d.]+)\\s*${spec.unit}$`, 'i') : /^(-?[\d.]+)$/;
    const m = str.match(re);
    if (!m) return null;
    const num = parseFloat(m[1]);
    return Number.isFinite(num) ? num : null;
}

function getVariableGenerators(name) {
    const map = {
        '--accent': [
            { name: 'Coolors', url: 'https://coolors.co' },
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' }
        ],
        '--btn-primary-bg': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'Coolors', url: 'https://coolors.co' }
        ],
        '--btn-secondary-bg': [
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' },
            { name: 'CSS Gradient', url: 'https://cssgradient.io' }
        ],
        '--transition-speed': [
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' },
            { name: 'Animista', url: 'https://animista.net' }
        ],
        '--accent-alt': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'uiGradients', url: 'https://uigradients.com' }
        ],
        '--accent-glow': [
            { name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }
        ],
        '--dark': [
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' },
            { name: 'Color Hunt', url: 'https://colorhunt.co' }
        ],
        '--light': [
            { name: 'WebAIM Contrast', url: 'https://webaim.org/resources/contrastchecker/' }
        ],
        '--body-bg': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'Hypercolor', url: 'https://hypercolor.dev' }
        ],
        '--site-font': [
            { name: 'Google Fonts', url: 'https://fonts.google.com' },
            { name: 'Fontpair', url: 'https://www.fontpair.co' }
        ],
        '--base-font-size': [
            { name: 'Type Scale', url: 'https://type-scale.com' }
        ],
        '--tag-font-size': [
            { name: 'Type Scale', url: 'https://type-scale.com' }
        ],
        '--hover-transform': [
            { name: 'Animista', url: 'https://animista.net' },
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' }
        ],
        '--hover-box-shadow': [
            { name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }
        ],
        '--card-shadow': [
            { name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }
        ],
        '--card-transition-speed': [
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' },
            { name: 'Animista', url: 'https://animista.net' }
        ],
        '--glass-blur': [
            { name: 'CSS Generators', url: 'https://css-generators.com' },
            { name: 'Glassmorphism', url: 'https://css.glass' }
        ],
        '--glass': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-bg-strong': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-border': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-border-strong': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--header-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--modal-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--tag-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--suggestion-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--card-bg-blur': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--header-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--btn-primary-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--btn-secondary-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }]
    };
    return map[name] || [];
}

const MDN_BASE = 'https://developer.mozilla.org/en-US/docs/Web/CSS/';

function getVariableDocs(name) {
    const map = {
        '--site-font': [{ name: 'MDN: font-family', url: MDN_BASE + 'font-family' }],
        '--base-font-size': [{ name: 'MDN: font-size', url: MDN_BASE + 'font-size' }],
        '--tag-font-size': [{ name: 'MDN: font-size', url: MDN_BASE + 'font-size' }],
        '--button-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--input-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--media-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--hover-transform': [{ name: 'MDN: transform', url: MDN_BASE + 'transform' }],
        '--hover-box-shadow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }],
        '--card-shadow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }],
        '--transition-speed': [{ name: 'MDN: transition', url: MDN_BASE + 'transition' }],
        '--card-transition-speed': [{ name: 'MDN: transition', url: MDN_BASE + 'transition' }],
        '--glass-blur': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--card-bg-blur': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--header-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--btn-primary-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--btn-secondary-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--body-bg': [{ name: 'MDN: radial-gradient()', url: MDN_BASE + 'gradient/radial-gradient' }],
        '--media-gap': [{ name: 'MDN: gap', url: MDN_BASE + 'gap' }],
        '--grid-col-width': [{ name: 'MDN: grid-template-columns', url: MDN_BASE + 'grid-template-columns' }],
        '--accent-glow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }]
    };
    return map[name] || [];
}

export class ExpertStylesEditor {
    constructor(options = {}) {
        this.applyAdaptiveText = options.applyAdaptiveText || (() => recalculateAllAdaptiveText());
        this.toggleBtn = document.getElementById('toggleExpertBtn');
        this.container = document.getElementById('expertSettingsContainer');
        this.variablesList = document.getElementById('expertVariablesList');
        this.initialized = false;
        this._resizeHandler = null;
    }

    open() {
        if (!this.container || !this.variablesList) return;
        this.container.style.display = 'block';
        if (this.toggleBtn) this.toggleBtn.textContent = 'Свернуть';
        if (this.variablesList.children.length === 0) {
            this.renderEditor();
        }
    }

    init() {
        if (!this.container || !this.variablesList) return;
        if (this.initialized) return;
        this.initialized = true;

        if (this.toggleBtn) {
            this.toggleBtn.addEventListener('click', () => {
                const isHidden = this.container.style.display === 'none';
                this.container.style.display = isHidden ? 'block' : 'none';
                this.toggleBtn.textContent = isHidden ? 'Свернуть' : 'Развернуть';

                if (isHidden && this.variablesList.children.length === 0) {
                    this.renderEditor();
                }
            });
        }

        // Initial application of saved values
        let lastChangedVar = null;
        let lastChangedVal = null;
        Object.keys(defaultVariables).forEach(varName => {
            const savedValue = localStorage.getItem('r34_expert_' + varName);
            if (savedValue) {
                document.documentElement.style.setProperty(varName, savedValue);
                lastChangedVar = varName;
                lastChangedVal = savedValue;
            }
        });
        if (lastChangedVar) {
            this.applyAdaptiveText(lastChangedVar, lastChangedVal);
        } else {
            recalculateAllAdaptiveText();
        }
    }

    _getModifiedCount() {
        return Object.keys(defaultVariables).reduce((acc, varName) => {
            return acc + (localStorage.getItem('r34_expert_' + varName) ? 1 : 0);
        }, 0);
    }

    _syncVariableEffects(varName, activeVal) {
        this.applyAdaptiveText(varName, activeVal);
        if (varName === '--scrollbar-width' || varName === '--scrollbar-thumb-color') {
            syncScrollbarStyles();
        }
    }

    renderEditor() {
        this.variablesList.innerHTML = '';

        if (this._resizeHandler) {
            window.removeEventListener('resize', this._resizeHandler);
            this._resizeHandler = null;
        }

        if (!document.getElementById('expert-live-styles')) {
            const style = document.createElement('style');
            style.id = 'expert-live-styles';
            style.textContent = `
                @keyframes livePulseGlow {
                    0%, 100% { box-shadow: 0 0 10px var(--accent-glow), 0 0 20px var(--accent-glow); transform: scale(1); }
                    50% { box-shadow: 0 0 28px var(--accent-glow), 0 0 50px var(--accent-glow); transform: scale(1.03); }
                }
                @keyframes liveMovingGradient {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
                .expert-scrollbar-demo::-webkit-scrollbar {
                    width: var(--scrollbar-width, 8px);
                    height: var(--scrollbar-width, 8px);
                }
                .expert-scrollbar-demo::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.3);
                    border-radius: 4px;
                }
                .expert-scrollbar-demo::-webkit-scrollbar-thumb {
                    background: var(--scrollbar-thumb-color, rgba(255, 255, 255, 0.2));
                    border-radius: 4px;
                }
            `;
            document.head.appendChild(style);
        }

        let activeCategory = 'all';
        let onlyModified = false;
        let searchQuery = '';

        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'expert-controls-bar';

        // Top row
        const topRow = document.createElement('div');
        topRow.className = 'expert-controls-top';

        const searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.className = 'expert-search-input';
        const updateSearchPlaceholder = () => {
            searchInput.placeholder = window.innerWidth <= 640 ? 'Поиск переменных...' : 'Поиск переменных (accent, radius, font)...';
        };
        updateSearchPlaceholder();
        this._resizeHandler = updateSearchPlaceholder;
        window.addEventListener('resize', this._resizeHandler, { passive: true });
        searchInput.setAttribute('aria-label', 'Поиск CSS-переменных');

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'expert-controls-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'expert-preset-btn expert-copy-btn';
        copyBtn.innerHTML = `${icon('copy', { size: 14 })}<span>Скопировать как CSS</span>`;
        copyBtn.title = 'Скопировать текущие переопределения переменных как CSS-код';
        copyBtn.addEventListener('click', async () => {
            const overrides = Object.keys(defaultVariables)
                .map(varName => {
                    const saved = localStorage.getItem('r34_expert_' + varName);
                    if (saved) return `  ${varName}: ${saved};`;
                    if (varName === '--accent') {
                        const themeAccent = localStorage.getItem('r34_theme_accent') || 'pink';
                        if (themeAccent !== 'pink') {
                            const computedAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
                            if (computedAccent) return `  --accent: ${computedAccent};`;
                        }
                    }
                    return null;
                })
                .filter(Boolean);

            const cssText = overrides.length > 0
                ? `:root {\n${overrides.join('\n')}\n}`
                : '';

            const original = copyBtn.innerHTML;
            if (!cssText) {
                copyBtn.innerHTML = '<span>Нет изменённых переменных</span>';
            } else {
                try {
                    if (!(await copyText(cssText))) throw new Error('copy failed');
                    copyBtn.innerHTML = `${icon('check', { size: 14 })}<span>Скопировано!</span>`;
                } catch (_) {
                    copyBtn.innerHTML = '<span>Не удалось скопировать</span>';
                }
            }
            setTimeout(() => { copyBtn.innerHTML = original; }, 1800);
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'expert-reset-btn';
        resetBtn.innerHTML = `${icon('rotateCcw', { size: 14 })}<span>Сбросить все настройки</span>`;
        resetBtn.title = 'Сбросить все экспертные переменные к значениям по умолчанию';
        resetBtn.addEventListener('click', async () => {
            const confirmed = window.showConfirmModal
                ? await window.showConfirmModal('Сбросить настройки', 'Сбросить все экспертные настройки стиля к значениям по умолчанию?')
                : confirm('Сбросить все настройки?');
            if (confirmed) {
                Object.keys(defaultVariables).forEach(varName => {
                    localStorage.removeItem('r34_expert_' + varName);
                    document.documentElement.style.removeProperty(varName);
                    this.applyAdaptiveText(varName, defaultVariables[varName].val);
                });
                syncScrollbarStyles();
                if (typeof window.applyThemeSettings === 'function') window.applyThemeSettings();
                this.renderEditor();
            }
        });

        actionsWrap.appendChild(copyBtn);
        actionsWrap.appendChild(resetBtn);

        topRow.appendChild(searchInput);
        topRow.appendChild(actionsWrap);
        controlsDiv.appendChild(topRow);

        // Presets row with visual swatches
        const presetsRow = document.createElement('div');
        presetsRow.className = 'expert-presets-row';
        const presetsLabel = document.createElement('span');
        presetsLabel.className = 'expert-presets-label';
        presetsLabel.textContent = 'Пресеты:';
        presetsRow.appendChild(presetsLabel);

        const presets = [
            { name: 'Стандарт (Розовый)', accent: '#ff3b6b', swatchBg: '#0c0d12' },
            { name: 'Киберпанк (Неон)', accent: '#00f0ff', swatchBg: '#081218' },
            { name: 'Изумрудный', accent: '#10b981', swatchBg: '#081410' },
            { name: 'Светлая тема', accent: '#6366f1', bg: '#f8fafc', swatchBg: '#f8fafc' }
        ];

        const currentAccent = (localStorage.getItem('r34_theme_accent') || 'pink').toLowerCase();
        const currentBg = (localStorage.getItem('r34_theme_bg') || 'auto').toLowerCase();

        presets.forEach(preset => {
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'expert-preset-btn';
            const isActivePreset = (
                (preset.accent === '#ff3b6b' && (currentAccent === 'pink' || currentAccent === '#ff3b6b') && currentBg === 'auto') ||
                (currentAccent === preset.accent.toLowerCase() && currentBg === (preset.bg || 'auto').toLowerCase())
            );
            pBtn.classList.toggle('is-active', isActivePreset);

            const swatch = document.createElement('span');
            swatch.className = 'expert-preset-swatch';
            swatch.style.background = `linear-gradient(135deg, ${preset.accent} 55%, ${preset.swatchBg} 55%)`;

            const pText = document.createElement('span');
            pText.textContent = preset.name;

            pBtn.appendChild(swatch);
            pBtn.appendChild(pText);
            pBtn.addEventListener('click', () => {
                applyAccentColor(preset.accent);
                const presetBg = preset.bg || 'auto';
                if (typeof window.setBackground === 'function') window.setBackground(presetBg);
                else localStorage.setItem('r34_theme_bg', presetBg);
                this.renderEditor();
            });
            presetsRow.appendChild(pBtn);
        });
        controlsDiv.appendChild(presetsRow);

        // Categories + Modified filter row
        const categories = [
            { id: 'all', name: 'Все переменные' },
            { id: 'colors', name: 'Цвета & Темы' },
            { id: 'layout', name: 'Сетка & Карточки' },
            { id: 'typography', name: 'Шрифты & Текст' },
            { id: 'effects', name: 'Эффекты & Анимация' }
        ];

        const categoryBar = document.createElement('div');
        categoryBar.className = 'expert-pills-row';

        const categoryBtns = {};
        categories.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'expert-pill';
            btn.classList.toggle('active', cat.id === activeCategory);
            btn.textContent = cat.name;

            btn.addEventListener('click', () => {
                activeCategory = cat.id;
                Object.keys(categoryBtns).forEach(k => {
                    categoryBtns[k].classList.toggle('active', k === activeCategory);
                });
                renderVariables();
            });

            categoryBtns[cat.id] = btn;
            categoryBar.appendChild(btn);
        });

        const modifiedFilterBtn = document.createElement('button');
        modifiedFilterBtn.type = 'button';
        modifiedFilterBtn.className = 'expert-pill expert-modified-pill';
        const modifiedTextSpan = document.createElement('span');
        modifiedTextSpan.textContent = 'Изменённые';
        const modifiedCountBadge = document.createElement('span');
        modifiedCountBadge.className = 'expert-count-badge';
        modifiedFilterBtn.appendChild(modifiedTextSpan);
        modifiedFilterBtn.appendChild(modifiedCountBadge);

        const updateModifiedBadge = () => {
            const modCount = this._getModifiedCount();
            modifiedCountBadge.textContent = String(modCount);
            modifiedFilterBtn.classList.toggle('has-items', modCount > 0);
        };
        updateModifiedBadge();

        modifiedFilterBtn.addEventListener('click', () => {
            onlyModified = !onlyModified;
            modifiedFilterBtn.classList.toggle('active', onlyModified);
            modifiedFilterBtn.setAttribute('aria-pressed', onlyModified ? 'true' : 'false');
            renderVariables();
        });
        modifiedFilterBtn.setAttribute('aria-pressed', 'false');
        categoryBar.appendChild(modifiedFilterBtn);

        controlsDiv.appendChild(categoryBar);
        this.variablesList.appendChild(controlsDiv);

        // Внешние генераторы — компактный спойлер
        const generatorsSpoiler = document.createElement('div');
        generatorsSpoiler.className = 'expert-generators-spoiler';

        const generatorsToggle = document.createElement('button');
        generatorsToggle.type = 'button';
        generatorsToggle.className = 'expert-generators-toggle';
        generatorsToggle.setAttribute('aria-expanded', 'false');
        generatorsToggle.innerHTML = `
            <span class="expert-generators-toggle-left">
                <span class="expert-generators-icon">${icon('globe', { size: 15 })}</span>
                <span>Внешние генераторы</span>
            </span>
            <svg class="expert-generators-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        `;

        const toolsBlock = document.createElement('div');
        toolsBlock.className = 'expert-generators-body';
        toolsBlock.hidden = true;

        const toolLink = (url, iconName, label) =>
            `<a href="${url}" target="_blank" rel="noopener noreferrer" class="expert-generator-link">${icon(iconName, { size: 14 })}<span>${label}</span></a>`;

        toolsBlock.innerHTML = `
            <div class="expert-generators-desc">
                Инструменты для подбора идеальных палитр, градиентов, эффекта стекла, теней и шрифтов:
            </div>
            <div class="expert-generators-links">
                ${toolLink('https://coolors.co', 'palette', 'Coolors (Палитры)')}
                ${toolLink('https://www.realtimecolors.com', 'eye', 'Realtime Colors')}
                ${toolLink('https://cssgradient.io', 'rainbow', 'CSS Gradient')}
                ${toolLink('https://css.glass', 'glass', 'Glassmorphism')}
                ${toolLink('https://css-generators.com', 'sparkles', 'CSS Generators')}
                ${toolLink('https://shadows.brumm.af', 'box', 'Brumm Box Shadow')}
                ${toolLink('https://fonts.google.com', 'type', 'Google Fonts')}
                ${toolLink('https://webaim.org/resources/contrastchecker/', 'contrast', 'WebAIM Contrast')}
                ${toolLink('https://uiverse.io', 'wand', 'Uiverse.io (UI)')}
            </div>
        `;

        generatorsToggle.addEventListener('click', () => {
            const isOpen = toolsBlock.hidden;
            toolsBlock.hidden = !isOpen;
            generatorsToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            generatorsSpoiler.classList.toggle('is-open', isOpen);
        });

        generatorsSpoiler.appendChild(generatorsToggle);
        generatorsSpoiler.appendChild(toolsBlock);
        this.variablesList.appendChild(generatorsSpoiler);

        const listContainer = document.createElement('div');
        listContainer.className = 'expert-variables-grid';
        listContainer.addEventListener('click', (e) => {
            const demoEl = e.target.closest('.expert-hover-demo');
            if (!demoEl) return;
            demoEl.classList.toggle('is-demo-active');
        });
        this.variablesList.appendChild(listContainer);

        const renderVariables = () => {
            listContainer.innerHTML = '';
            let count = 0;
            updateModifiedBadge();

            Object.keys(defaultVariables).forEach(varName => {
                const savedValue = localStorage.getItem('r34_expert_' + varName);
                const itemCat = categoryMap[varName] || 'colors';

                if (activeCategory !== 'all' && itemCat !== activeCategory) {
                    return;
                }

                if (onlyModified && !savedValue) {
                    return;
                }

                if (searchQuery) {
                    const q = searchQuery.toLowerCase();
                    const desc = (defaultVariables[varName].desc || '').toLowerCase();
                    if (!varName.toLowerCase().includes(q) && !desc.includes(q)) {
                        return;
                    }
                }

                count++;

                if (savedValue) {
                    document.documentElement.style.setProperty(varName, savedValue);
                }

                const defVal = defaultVariables[varName].val;
                const activeThemeAccent = varName === '--accent'
                    ? (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || defVal)
                    : null;
                const currentVal = savedValue || activeThemeAccent || defVal;

                const row = document.createElement('div');
                row.className = 'expert-card-row';
                row.classList.toggle('is-modified', Boolean(savedValue));

                const labelContainer = document.createElement('div');
                labelContainer.className = 'expert-card-meta';

                const labelRow = document.createElement('div');
                labelRow.className = 'expert-card-top';

                const nameGroup = document.createElement('div');
                nameGroup.className = 'expert-name-group';

                const label = document.createElement('label');
                label.className = 'expert-var-name';
                label.textContent = varName;

                const modBadge = document.createElement('span');
                modBadge.className = 'expert-modified-badge';
                modBadge.textContent = 'Изменено';
                modBadge.hidden = !savedValue;

                nameGroup.appendChild(label);
                nameGroup.appendChild(modBadge);

                const topActions = document.createElement('div');
                topActions.className = 'expert-card-top-actions';

                const singleResetBtn = document.createElement('button');
                singleResetBtn.type = 'button';
                singleResetBtn.className = 'expert-single-reset-btn';
                singleResetBtn.innerHTML = icon('rotateCcw', { size: 14 });
                singleResetBtn.title = 'Сбросить переменную';
                singleResetBtn.setAttribute('aria-label', 'Сбросить переменную');
                singleResetBtn.hidden = !savedValue;

                const infoBtn = document.createElement('button');
                infoBtn.type = 'button';
                infoBtn.className = 'expert-info-btn';
                infoBtn.setAttribute('aria-expanded', 'false');
                infoBtn.textContent = 'Пример и справка';
                infoBtn.title = 'Показать примеры и описание';

                topActions.appendChild(singleResetBtn);
                topActions.appendChild(infoBtn);
                labelRow.appendChild(nameGroup);
                labelRow.appendChild(topActions);

                const desc = document.createElement('div');
                desc.className = 'expert-var-desc';
                desc.textContent = defaultVariables[varName].desc;

                const docs = getVariableDocs(varName);
                const gens = getVariableGenerators(varName);
                let genContainer = null;
                if ((docs && docs.length > 0) || (gens && gens.length > 0)) {
                    genContainer = document.createElement('div');
                    genContainer.className = 'expert-links-container';

                    const genTitle = document.createElement('span');
                    genTitle.className = 'expert-links-title';
                    genTitle.innerHTML = icon('link', { size: 12 }) + ' Документация и источники:';
                    genContainer.appendChild(genTitle);

                    const linksRow = document.createElement('div');
                    linksRow.className = 'expert-links-row';

                    (docs || []).forEach(d => {
                        const link = document.createElement('a');
                        link.href = d.url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.className = 'expert-link-item expert-link-docs';
                        link.innerHTML = icon('book', { size: 12 }) + ' ' + d.name;
                        linksRow.appendChild(link);
                    });

                    (gens || []).forEach(g => {
                        const link = document.createElement('a');
                        link.href = g.url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.className = 'expert-link-item expert-link-tools';
                        link.innerHTML = icon('wand', { size: 12 }) + ' ' + g.name;
                        linksRow.appendChild(link);
                    });

                    genContainer.appendChild(linksRow);
                }

                const helpBox = document.createElement('div');
                helpBox.className = 'expert-help-panel';
                helpBox.innerHTML = defaultVariables[varName].help;

                infoBtn.addEventListener('click', () => {
                    const isHidden = helpBox.style.display === 'none' || !helpBox.style.display;
                    helpBox.style.display = isHidden ? 'block' : 'none';
                    infoBtn.classList.toggle('active', isHidden);
                    infoBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
                });

                labelContainer.appendChild(labelRow);
                labelContainer.appendChild(desc);
                if (genContainer) labelContainer.appendChild(genContainer);
                labelContainer.appendChild(helpBox);

                // Controls section: direct visual controls + raw CSS input
                const controlsWrap = document.createElement('div');
                controlsWrap.className = 'expert-controls-wrap';

                const inputWrapper = document.createElement('div');
                inputWrapper.className = 'expert-input-row';

                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'expert-var-input';
                input.value = currentVal;
                input.placeholder = defVal;
                input.setAttribute('aria-label', varName);

                let colorPicker = null;
                let alphaSlider = null;
                let alphaReadout = null;
                let rangeSlider = null;
                let rangeBadge = null;
                let chipsEls = [];

                const colorMode = COLOR_TOKEN_MODE[varName] || null;
                const rangeSpec = RANGE_SPECS[varName] || null;
                const quickChips = QUICK_CHIPS[varName] || null;

                const markModifiedState = (isCustom) => {
                    row.classList.toggle('is-modified', isCustom);
                    modBadge.hidden = !isCustom;
                    singleResetBtn.hidden = !isCustom;
                    updateModifiedBadge();
                };

                const syncVisualControlsFromText = (valText) => {
                    if (colorPicker && colorMode) {
                        const parsed = resolveColorForPicker(varName, valText);
                        colorPicker.value = rgbToHex(parsed.r, parsed.g, parsed.b);
                        if (alphaSlider && alphaReadout) {
                            const pct = Math.round(parsed.a * 100);
                            alphaSlider.value = String(pct);
                            alphaReadout.textContent = `${pct}%`;
                            setRangeGradient(alphaSlider);
                        }
                    }
                    if (rangeSlider && rangeSpec) {
                        const num = parseNumericToken(valText, rangeSpec);
                        if (num !== null) {
                            const clamped = Math.max(rangeSpec.min, Math.min(rangeSpec.max, num));
                            rangeSlider.value = String(clamped);
                            if (rangeBadge) rangeBadge.textContent = `${clamped}${rangeSpec.unit}`;
                            setRangeGradient(rangeSlider);
                        }
                    }
                    if (chipsEls.length > 0) {
                        const norm = valText.trim();
                        chipsEls.forEach(({ btn, val }) => {
                            btn.classList.toggle('active', norm === val.trim());
                        });
                    }
                };

                const commitValue = (rawNextVal, { save = true, syncControls = true } = {}) => {
                    const trimmed = rawNextVal.trim();
                    const activeVal = trimmed || defVal;
                    input.value = activeVal;

                    if (varName === '--accent') {
                        if (/^#([0-9a-f]{3}){1,2}$/i.test(activeVal)) {
                            applyAccentColor(activeVal);
                        } else {
                            document.documentElement.style.setProperty(varName, activeVal);
                        }
                        markModifiedState(Boolean(trimmed && trimmed.toLowerCase() !== defVal.toLowerCase()));
                        if (syncControls) syncVisualControlsFromText(activeVal);
                        return;
                    }

                    document.documentElement.style.setProperty(varName, activeVal);
                    this._syncVariableEffects(varName, activeVal);

                    const isCustom = Boolean(save && trimmed && trimmed !== defVal);
                    if (isCustom) {
                        localStorage.setItem('r34_expert_' + varName, trimmed);
                    } else {
                        localStorage.removeItem('r34_expert_' + varName);
                    }
                    markModifiedState(isCustom);
                    if (syncControls) syncVisualControlsFromText(activeVal);
                };

                if (colorMode) {
                    const initialColor = resolveColorForPicker(varName, currentVal);
                    colorPicker = document.createElement('input');
                    colorPicker.type = 'color';
                    colorPicker.className = 'expert-color-picker';
                    colorPicker.value = rgbToHex(initialColor.r, initialColor.g, initialColor.b);
                    colorPicker.title = 'Выбрать цвет на палитре';
                    colorPicker.setAttribute('aria-label', `${varName} палитра`);

                    colorPicker.addEventListener('input', () => {
                        const picked = parseColorString(colorPicker.value);
                        if (!picked) return;
                        if (colorMode === 'hex') {
                            commitValue(colorPicker.value, { syncControls: false });
                            return;
                        }
                        const alpha = alphaSlider ? parseInt(alphaSlider.value, 10) / 100 : initialColor.a;
                        const preferHex = alpha >= 1 && currentVal.trim().startsWith('#');
                        const formatted = formatColorValue(picked.r, picked.g, picked.b, alpha, preferHex);
                        commitValue(formatted, { syncControls: false });
                    });

                    inputWrapper.appendChild(colorPicker);
                }

                inputWrapper.appendChild(input);
                controlsWrap.appendChild(inputWrapper);

                // Alpha slider for translucent color tokens
                if (colorMode === 'rgba') {
                    const initialColor = resolveColorForPicker(varName, currentVal);
                    const alphaPct = Math.round(initialColor.a * 100);

                    const alphaRow = document.createElement('div');
                    alphaRow.className = 'expert-slider-row';

                    const alphaLabel = document.createElement('span');
                    alphaLabel.className = 'expert-slider-label';
                    alphaLabel.textContent = 'Прозрачность';

                    alphaSlider = document.createElement('input');
                    alphaSlider.type = 'range';
                    alphaSlider.className = 'r34-range r34-range-gradient expert-var-range';
                    alphaSlider.min = '0';
                    alphaSlider.max = '100';
                    alphaSlider.step = '2';
                    alphaSlider.value = String(alphaPct);
                    alphaSlider.setAttribute('aria-label', `${varName} прозрачность`);

                    alphaReadout = document.createElement('span');
                    alphaReadout.className = 'expert-slider-value';
                    alphaReadout.textContent = `${alphaPct}%`;

                    setRangeGradient(alphaSlider);

                    alphaSlider.addEventListener('input', () => {
                        const pct = parseInt(alphaSlider.value, 10);
                        alphaReadout.textContent = `${pct}%`;
                        setRangeGradient(alphaSlider);
                        const parsed = parseColorString(colorPicker ? colorPicker.value : '') || resolveColorForPicker(varName, input.value);
                        const formatted = formatColorValue(parsed.r, parsed.g, parsed.b, pct / 100, false);
                        commitValue(formatted, { syncControls: false });
                    });

                    alphaRow.appendChild(alphaLabel);
                    alphaRow.appendChild(alphaSlider);
                    alphaRow.appendChild(alphaReadout);
                    controlsWrap.appendChild(alphaRow);
                }

                // Numeric range slider
                if (rangeSpec) {
                    const parsedNum = parseNumericToken(currentVal, rangeSpec);
                    const fallbackNum = parseNumericToken(defVal, rangeSpec) ?? rangeSpec.min;
                    const initNum = parsedNum !== null ? parsedNum : fallbackNum;

                    const rangeRow = document.createElement('div');
                    rangeRow.className = 'expert-slider-row';

                    rangeSlider = document.createElement('input');
                    rangeSlider.type = 'range';
                    rangeSlider.className = 'r34-range r34-range-gradient expert-var-range';
                    rangeSlider.min = String(rangeSpec.min);
                    rangeSlider.max = String(rangeSpec.max);
                    rangeSlider.step = String(rangeSpec.step);
                    rangeSlider.value = String(Math.max(rangeSpec.min, Math.min(rangeSpec.max, initNum)));
                    rangeSlider.setAttribute('aria-label', `${varName} ползунок`);

                    rangeBadge = document.createElement('span');
                    rangeBadge.className = 'expert-slider-value';
                    rangeBadge.textContent = `${initNum}${rangeSpec.unit}`;

                    setRangeGradient(rangeSlider);

                    rangeSlider.addEventListener('input', () => {
                        const valNum = parseFloat(rangeSlider.value);
                        const formatted = `${valNum}${rangeSpec.unit}`;
                        rangeBadge.textContent = formatted;
                        setRangeGradient(rangeSlider);
                        commitValue(formatted, { syncControls: false });
                    });

                    rangeRow.appendChild(rangeSlider);
                    rangeRow.appendChild(rangeBadge);
                    controlsWrap.appendChild(rangeRow);
                }

                // Quick option chips
                if (quickChips && quickChips.length > 0) {
                    const chipsRow = document.createElement('div');
                    chipsRow.className = 'expert-quick-chips';
                    quickChips.forEach(chip => {
                        const cBtn = document.createElement('button');
                        cBtn.type = 'button';
                        cBtn.className = 'expert-quick-chip';
                        cBtn.textContent = chip.label;
                        cBtn.classList.toggle('active', currentVal.trim() === chip.val.trim());
                        cBtn.addEventListener('click', () => {
                            commitValue(chip.val);
                        });
                        chipsEls.push({ btn: cBtn, val: chip.val });
                        chipsRow.appendChild(cBtn);
                    });
                    controlsWrap.appendChild(chipsRow);
                }

                input.addEventListener('input', () => {
                    const raw = input.value;
                    const val = raw.trim();
                    const activeVal = val || defVal;

                    if (varName === '--accent') {
                        if (/^#([0-9a-f]{3}){1,2}$/i.test(activeVal)) {
                            applyAccentColor(activeVal);
                        }
                        syncVisualControlsFromText(activeVal);
                        return;
                    }

                    document.documentElement.style.setProperty(varName, activeVal);
                    this._syncVariableEffects(varName, activeVal);

                    const isCustom = Boolean(val && val !== defVal);
                    if (isCustom) {
                        localStorage.setItem('r34_expert_' + varName, val);
                    } else {
                        localStorage.removeItem('r34_expert_' + varName);
                    }
                    markModifiedState(isCustom);
                    syncVisualControlsFromText(activeVal);
                });

                singleResetBtn.addEventListener('click', () => {
                    localStorage.removeItem('r34_expert_' + varName);
                    document.documentElement.style.removeProperty(varName);
                    if (varName === '--accent') {
                        applyAccentColor('pink');
                    } else {
                        this._syncVariableEffects(varName, defVal);
                    }
                    if (onlyModified) {
                        renderVariables();
                        return;
                    }
                    const restored = varName === '--accent'
                        ? (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || defVal)
                        : defVal;
                    input.value = restored;
                    syncVisualControlsFromText(restored);
                    markModifiedState(false);
                });

                row.appendChild(labelContainer);
                row.appendChild(controlsWrap);
                listContainer.appendChild(row);
            });

            if (count === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'expert-empty-state';
                emptyDiv.textContent = onlyModified ? 'Нет изменённых переменных' : 'Переменные не найдены';
                listContainer.appendChild(emptyDiv);
            }
        };

        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim();
            renderVariables();
        });

        renderVariables();
    }
}
