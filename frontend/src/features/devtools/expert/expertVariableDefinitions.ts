import { icon } from '../../../shared/utils/icons';

export interface ExpertVariableDef {
    val: string;
    desc: string;
    help: string;
}

export interface RangeSpec {
    min: number;
    max: number;
    step: number;
    unit: string;
}

export type ColorTokenMode = 'hex' | 'rgba';

export interface QuickChip {
    label: string;
    val: string;
}


export const defaultVariables: Record<string, ExpertVariableDef> = {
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
        val: '0px',
        desc: 'Ширина (толщина) полосы прокрутки',
        help: '<div class="expert-help-title">' + icon('ruler', { size: 16 }) + ' Толщина ползунка скролла</div>Ширина встроенного кастомного скроллбара браузера.<br><br><b>' + icon('lightbulb', { size: 16 }) + ' Значения:</b> <code>0px</code> (базовый), <code>4px</code> (ультратонкий), <code>8px</code>, <code>12px</code><br><br><b>' + icon('eye', { size: 16 }) + ' Живой скроллбар (попробуйте прокрутить блок справа):</b><br><div class="expert-help-stage"><div style="width:var(--scrollbar-width); height:45px; background:var(--accent); border-radius:4px; box-shadow:0 0 10px var(--accent-glow); transition:width 0.2s;"></div><div class="expert-scrollbar-demo" style="height:45px; width:120px; overflow-y:scroll; background:#08090d; padding:6px; border-radius:6px; font-size:0.65rem; color:#aaa; border:1px solid rgba(255,255,255,0.1);">Строка 1<br>Строка 2<br>Строка 3<br>Строка 4<br>Строка 5</div></div>'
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

export const categoryMap: Record<string, string> = {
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
export const RANGE_SPECS: Record<string, RangeSpec> = {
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
export const COLOR_TOKEN_MODE: Record<string, ColorTokenMode> = {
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
export const QUICK_CHIPS: Record<string, QuickChip[]> = {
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
