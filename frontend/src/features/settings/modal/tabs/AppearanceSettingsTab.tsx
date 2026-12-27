import React from 'react';
import { AppearancePreview } from './appearance/AppearancePreview';
import { AppearanceThemeSection } from './appearance/themeSection';
import { AppearanceGridSection } from './appearance/gridSection';
import { AppearanceCardEffectsSection } from './appearance/cardEffectsSection';
import { AppearanceTagsSection } from './appearance/tagsSection';
import { AppearanceFestiveSection } from './appearance/festiveSection';
import { AppearanceScrollbarSection } from './appearance/scrollbarSection';

export const AppearanceSettingsTab = React.memo(function AppearanceSettingsTab() {
  return (
            <div
              id="settings-pane-appearance"
              className="settings-tab-pane r34-hidden"
              role="tabpanel"
              aria-labelledby="settings-tab-appearance"
              data-category-label="Оформление"
            >
              <div className="advanced-settings-layout">
                {/* Превью: справа на ПК, сворачиваемая плашка сверху на мобильных */}
                <AppearancePreview />

                {/* Колонка опций Оформления */}
                <div className="advanced-options-col">
                  <AppearanceThemeSection />
                  <AppearanceGridSection />
                  <AppearanceCardEffectsSection />
                  <AppearanceTagsSection />
                  <AppearanceFestiveSection />
                  <AppearanceScrollbarSection />
                </div>
                {/* /advanced-options-col */}
              </div>
              {/* /advanced-settings-layout */}
            </div>
  );
});
