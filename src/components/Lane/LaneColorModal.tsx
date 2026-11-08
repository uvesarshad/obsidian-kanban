import { App, Modal } from 'obsidian';
import { t } from 'src/lang/helpers';

import { c } from '../helpers';
import { LANE_COLOR_PRESETS, normalizeLaneColor } from './laneColor';

// New strings fall back to English until the locale files carry the key.

/** Expands `#rgb` to `#rrggbb` and drops alpha: what `<input type="color">` accepts. */
function toInputHex(color: string | null): string {
  if (!color || color[0] !== '#') return '#888888';
  if (color.length === 4) {
    return '#' + color[1] + color[1] + color[2] + color[2] + color[3] + color[3];
  }
  return color.slice(0, 7);
}

/**
 * Small modal to pick the colour of one lane: preset swatches (theme
 * variables) plus a custom colour input. Save calls `onSave` with the chosen
 * colour; Clear calls `onSave(null)`.
 */
export class LaneColorModal extends Modal {
  private selected: string | null;

  constructor(
    app: App,
    private laneTitle: string,
    initial: string | null,
    private onSave: (color: string | null) => void
  ) {
    super(app);
    this.selected = normalizeLaneColor(initial);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass(c('lane-color-modal'));

    this.titleEl.setText(t('Set color…'));

    const grid = contentEl.createDiv({
      cls: c('lane-color-swatches'),
      attr: { role: 'radiogroup', 'aria-label': this.laneTitle },
    });

    const swatches: { value: string; el: HTMLElement }[] = [];

    const refresh = () => {
      for (const s of swatches) {
        const on = s.value === this.selected;
        s.el.toggleClass('is-selected', on);
        s.el.setAttr('aria-checked', on ? 'true' : 'false');
      }
    };

    for (const preset of LANE_COLOR_PRESETS) {
      const el = grid.createEl('button', {
        cls: c('lane-color-swatch'),
        attr: {
          type: 'button',
          role: 'radio',
          'aria-label': t(preset.name as Parameters<typeof t>[0]),
        },
      });
      el.style.setProperty('--swatch-color', preset.value);
      el.onclick = () => {
        this.selected = preset.value;
        refresh();
      };
      swatches.push({ value: preset.value, el });
    }

    const custom = contentEl.createDiv({ cls: c('lane-color-custom') });
    const label = custom.createEl('label', { text: t('Custom color') });
    const picker = label.createEl('input', {
      cls: c('lane-color-input'),
      attr: { type: 'color' },
    });
    picker.value = toInputHex(this.selected);
    picker.oninput = () => {
      this.selected = normalizeLaneColor(picker.value);
      refresh();
    };

    refresh();

    const buttons = contentEl.createDiv({ cls: c('lane-color-buttons') });

    const save = buttons.createEl('button', { cls: 'mod-cta', text: t('Save') });
    save.onclick = () => {
      this.onSave(this.selected);
      this.close();
    };

    const clear = buttons.createEl('button', { text: t('Clear') });
    clear.onclick = () => {
      this.onSave(null);
      this.close();
    };
  }

  onClose() {
    this.contentEl.empty();
  }
}
