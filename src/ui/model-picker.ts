import { Setting } from 'obsidian';
import { createAIService, AIConnectionSettings } from '../modules/ai-service';
import { localCensorService } from '../modules/local-censor';

export function modelPicker(root: HTMLElement, settings: AIConnectionSettings, label: string, current: string,
    select: (value: string) => void | Promise<void>, local = false) {
    const row = new Setting(root).setName(label);
    const holder = row.controlEl;
    let version = 0;
    const draw = (models: string[]) => {
        holder.empty();
        row.addDropdown(d => {
            d.addOption('', 'Choose a model');
            for (const id of new Set([...models, current].filter(Boolean))) d.addOption(id, id);
            d.setValue(current).onChange(async value => {
                current = value;
                await select(value);
            });
        }).addButton(b => b.setButtonText('Refresh models').onClick(refresh));
    };
    const refresh = async () => {
        const request = ++version;
        row.setDesc('Loading models…');
        try {
            const provider = local ? localCensorService(settings) : createAIService(settings);
            const models = await provider.listModels();
            if (version !== request) return;
            draw(models);
            row.setDesc(!models.length ? 'No models returned. Check AI connection and refresh.'
                : current && !models.includes(current) ? 'Saved model is absent from the server list. Choose a model or refresh.'
                : `${models.length} models available.`);
        } catch (e) {
            if (version === request) row.setDesc(e instanceof Error ? e.message : 'Could not load models.');
        }
    };
    draw([]);
    void refresh();
}
