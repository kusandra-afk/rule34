import { debounce, getMaxAllowedColumns } from '../../utils.js';
import { showToast } from '../../utils/toast.js';

export function initAppearanceGalleryControls({
    gallery,
    galleryController,
    tagSearch,
    sortState,
    setCurrentSort,
    scrollToTopForFloatingSearch,
    updateColumnsSelectorUI,
    applyPcOnlyDisabledState,
    updateLikesGroupVisibility,
    updateDurationContainerUI,
    handleDurationChange
}) {    const durationPresetBtns = document.querySelectorAll('.duration-preset-btn');
    const settingsColumnsGroup = document.getElementById('settingsColumnsGroup');
    const settingsSortSelect = document.getElementById('settingsSortSelect');
    const settingsMinLikesInput = document.getElementById('settingsMinLikesInput');
    const settingsHdCheckbox = document.getElementById('settingsHdCheckbox');
    const settingsOnlyGifsCheckbox = document.getElementById('settingsOnlyGifsCheckbox');
    const settingsMinDurationEnabledCheckbox = document.getElementById('settingsMinDurationEnabledCheckbox');
    const settingsMinDurationInput = document.getElementById('settingsMinDurationInput');

        // --- Обработчики кликов по кнопкам колонок ---
        if (settingsColumnsGroup) {
    settingsColumnsGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.col-btn');
        if (!btn) return;

        const colsVal = btn.getAttribute('data-cols');
        const num = parseInt(colsVal, 10);
        if (isNaN(num)) return;

        // Недоступная на этой ширине экрана кнопка не выбирается вообще —
        // только тост с объяснением. Раньше клик всё равно применял и
        // подсвечивал значение (просто урезанное при отрисовке), что
        // выглядело так, будто выбор сработал, хотя внешне ничего не
        // менялось.
        if (btn.classList.contains('col-btn-unavailable')) {
            const maxAllowed = getMaxAllowedColumns();
            showToast(`Ваш экран слишком мал для ${num} колонок — сейчас доступно максимум ${maxAllowed}`, 'warning');
            return;
        }

        if (gallery && typeof gallery.setColumns === 'function') {
            gallery.setColumns(num, false);
        }
        updateColumnsSelectorUI(colsVal, false);
    });
        }

        // Инициализация колонок при первом запуске
        const initCols = localStorage.getItem('r34_gallery_cols') || '1';
        const initIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
        if (gallery && typeof gallery.setColumns === 'function') {
    gallery.setColumns(parseInt(initCols, 10), initIsCustom);
        }
        updateColumnsSelectorUI(initCols, initIsCustom);
        applyPcOnlyDisabledState();

        // Порог, после которого экран урезает число колонок (gallery.js /
        // favoritesManager.js), зависит от ширины окна — при повороте телефона
        // или изменении размера окна на ПК какая-то из кнопок 1-5 может
        // перестать/начать помещаться, так что список disabled-кнопок держим
        // актуальным, а не только на момент открытия настроек.
        window.addEventListener('resize', debounce(() => {
    const savedCols = localStorage.getItem('r34_gallery_cols') || '1';
    const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
    updateColumnsSelectorUI(savedCols, savedIsCustom);
        }, 200));

        // Изменение сортировки в настройках
        if (settingsSortSelect) {
    settingsSortSelect.addEventListener('change', () => {
        const val = settingsSortSelect.value;
        sortState.value = val;
        setCurrentSort(val);
        localStorage.setItem('r34_current_sort', val);
        scrollToTopForFloatingSearch();
        
        updateLikesGroupVisibility();
        
        if (galleryController) {
            galleryController.page = 0;
            galleryController.reachedEnd = false;
            galleryController.isInitialLoad = true;
            if (gallery) gallery.realCount = undefined;
            if (tagSearch) {
                galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
            }
        }
    });
        }

        // Совместить случайный поиск с лайками checkbox
        const settingsCombineRandomLikesCheckbox = document.getElementById('settingsCombineRandomLikesCheckbox');
        if (settingsCombineRandomLikesCheckbox) {
    settingsCombineRandomLikesCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_combine_random_likes', settingsCombineRandomLikesCheckbox.checked ? 'true' : 'false');
        updateLikesGroupVisibility();
        
        if (sortState.value === 'random' && galleryController && tagSearch) {
            galleryController.page = 0;
            galleryController.reachedEnd = false;
            galleryController.isInitialLoad = true;
            if (gallery) gallery.realCount = undefined;
            galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
        }
    });
        }

        // Изменение порога лайков
        let minLikesDebounceTimeout = null;
        if (settingsMinLikesInput) {
    settingsMinLikesInput.addEventListener('input', () => {
        let val = parseInt(settingsMinLikesInput.value, 10);
        if (isNaN(val) || val < 0) val = 0;
        localStorage.setItem('r34_min_likes', val.toString());
        
        const combineEnabled = settingsCombineRandomLikesCheckbox ? settingsCombineRandomLikesCheckbox.checked : (localStorage.getItem('r34_combine_random_likes') === 'true');
        if (sortState.value === 'likes' || (sortState.value === 'random' && combineEnabled)) {
            if (minLikesDebounceTimeout) clearTimeout(minLikesDebounceTimeout);
            minLikesDebounceTimeout = setTimeout(() => {
                if (galleryController && tagSearch) {
                    galleryController.page = 0;
                    galleryController.reachedEnd = false;
                    galleryController.isInitialLoad = true;
                    if (gallery) gallery.realCount = undefined;
                    galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
                }
            }, 800);
        }
    });

    settingsMinLikesInput.addEventListener('change', () => {
        if (minLikesDebounceTimeout) {
            clearTimeout(minLikesDebounceTimeout);
            minLikesDebounceTimeout = null;
        }
        let val = parseInt(settingsMinLikesInput.value, 10);
        if (isNaN(val) || val < 0) val = 0;
        localStorage.setItem('r34_min_likes', val.toString());
        
        const combineEnabled = settingsCombineRandomLikesCheckbox ? settingsCombineRandomLikesCheckbox.checked : (localStorage.getItem('r34_combine_random_likes') === 'true');
        if (sortState.value === 'likes' || (sortState.value === 'random' && combineEnabled)) {
            if (galleryController && tagSearch) {
                galleryController.page = 0;
                galleryController.reachedEnd = false;
                galleryController.isInitialLoad = true;
                if (gallery) gallery.realCount = undefined;
                galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
            }
        }
    });
        }

        // Минимальная длительность видео
        if (settingsMinDurationEnabledCheckbox) {
    settingsMinDurationEnabledCheckbox.addEventListener('change', () => {
        const enabled = settingsMinDurationEnabledCheckbox.checked;
        // «Только GIF» и фильтр длительности взаимоисключающие.
        const gifWasEnabled = !!settingsOnlyGifsCheckbox && settingsOnlyGifsCheckbox.checked;
        localStorage.setItem('r34_min_duration_enabled', enabled ? 'true' : 'false');
        if (enabled && gifWasEnabled) {
            settingsOnlyGifsCheckbox.checked = false;
            localStorage.setItem('r34_only_gifs', 'false');
        }
        updateDurationContainerUI(enabled);
        if (enabled && gifWasEnabled) {
            // Лента была загружена с тегом gif — перезагружаем её без него.
            scrollToTopForFloatingSearch();
            if (gallery && typeof gallery.updateCountDisplay === 'function') {
                gallery.updateCountDisplay();
            }
            if (galleryController && tagSearch) {
                galleryController.resetAndLoad(tagSearch.getTagsQuery());
            }
            return;
        }
        if (gallery && typeof gallery.applyDurationFilter === 'function') {
            gallery.applyDurationFilter();
        }
        if (gallery && typeof gallery.updateCountDisplay === 'function') {
            gallery.updateCountDisplay();
        }
    });
        }

        if (settingsMinDurationInput) {
    settingsMinDurationInput.addEventListener('input', () => {
        let val = parseInt(settingsMinDurationInput.value, 10);
        if (isNaN(val)) val = 0;
        handleDurationChange(val);
    });

    settingsMinDurationInput.addEventListener('change', () => {
        let val = parseInt(settingsMinDurationInput.value, 10);
        if (isNaN(val)) val = 0;
        handleDurationChange(val);
    });
        }

        if (durationPresetBtns.length > 0) {
    durationPresetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = parseInt(btn.getAttribute('data-val'), 10);
            handleDurationChange(val);
        });
    });
        }

        // HD Checkbox
        if (settingsHdCheckbox) {
    settingsHdCheckbox.addEventListener('change', () => {
        const isChecked = settingsHdCheckbox.checked;
        localStorage.setItem('r34_hd_enabled', isChecked ? 'true' : 'false');
        localStorage.setItem('r34_image_hd_enabled', isChecked ? 'true' : 'false');
        const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox');
        if (isChecked && settingsSaveDataCheckbox && settingsSaveDataCheckbox.checked) {
            settingsSaveDataCheckbox.checked = false;
            localStorage.setItem('r34_save_data', 'false');
        }
        // Reload all media containers to apply new quality setting
        document.querySelectorAll('.media-container').forEach(container => {
            container.dataset.loaded = "0";
            if (gallery && gallery.observer) {
                gallery.observer.unobserve(container);
                gallery.observer.observe(container);
            }
        });
    });
        }

        // Save Data Checkbox
        const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox');
        if (settingsSaveDataCheckbox) {
    settingsSaveDataCheckbox.addEventListener('change', () => {
        const isChecked = settingsSaveDataCheckbox.checked;
        localStorage.setItem('r34_save_data', isChecked ? 'true' : 'false');
        if (isChecked && settingsHdCheckbox && settingsHdCheckbox.checked) {
            settingsHdCheckbox.checked = false;
            localStorage.setItem('r34_hd_enabled', 'false');
            localStorage.setItem('r34_image_hd_enabled', 'false');
        }
        // Reload all media containers to apply new quality setting
        document.querySelectorAll('.media-container').forEach(container => {
            container.dataset.loaded = "0";
            if (gallery && gallery.observer) {
                gallery.observer.unobserve(container);
                gallery.observer.observe(container);
            }
        });
    });
        }

        // Только GIF
        if (settingsOnlyGifsCheckbox) {
    settingsOnlyGifsCheckbox.addEventListener('change', () => {
        const enabled = settingsOnlyGifsCheckbox.checked;
        // «Только GIF» и фильтр длительности взаимоисключающие.
        if (enabled) {
            if (settingsMinDurationEnabledCheckbox && settingsMinDurationEnabledCheckbox.checked) {
                settingsMinDurationEnabledCheckbox.checked = false;
            }
            localStorage.setItem('r34_min_duration_enabled', 'false');
            updateDurationContainerUI(false);
        }
        localStorage.setItem('r34_only_gifs', enabled ? 'true' : 'false');
        scrollToTopForFloatingSearch();
        if (gallery && typeof gallery.applyDurationFilter === 'function') {
            gallery.applyDurationFilter();
        }
        if (gallery && typeof gallery.updateCountDisplay === 'function') {
            gallery.updateCountDisplay();
        }
        if (galleryController && tagSearch) {
            galleryController.resetAndLoad(tagSearch.getTagsQuery());
        }
    });
        }

}
