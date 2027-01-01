import { App, Modal, Setting, Notice, TFile, TFolder } from 'obsidian';
import { YamlTemplateService } from '../modules/yaml-template';
import { CoherenceSettings } from '../types';

export class YamlTemplateModal extends Modal {
    service: YamlTemplateService;
    target: TFile | TFolder | null;
    recursive = false;
    addDate = true;
    template: string;

    constructor(app: App, private settings: CoherenceSettings, target?: TFile | TFolder, private persist?: () => Promise<void>) {
        super(app);
        this.service = new YamlTemplateService(app);
        this.target = target || null;
        this.recursive = settings.yamlRecursive;
        this.addDate = settings.yamlAddDate;
        this.template = settings.yamlTemplate ?? "date\nsummary\nsummary model\naudited\nrating";
    }

    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        new Setting(contentEl).setName('Apply YAML template').setHeading();

        if (this.target) {
            const type = this.target instanceof TFile ? 'File' : 'Folder';
            contentEl.createEl('p', { text: `Target: ${this.target.name} (${type})` });
        } else {
            contentEl.createEl('p', { text: 'No target selected.', cls: 'error-text' });
            return;
        }

        const placeholder = 'date\nsummary\ntags';

        new Setting(contentEl)
            .setName('Template fields')
            .setDesc('One field per line. Applied fields and options are remembered for next time.')
            .addTextArea(text => text
                .setValue(this.template)
                .setPlaceholder(placeholder)
                .onChange(v => this.template = v));


        const desc = 'If filename starts with YYYY-MM-DD, add it to "date" field.';
        new Setting(contentEl)
            .setName('Add date from filename')
            .setDesc(desc)
            .addToggle(t => t.setValue(this.addDate).onChange(v => this.addDate = v));

        if (!(this.target instanceof TFile)) {
            new Setting(contentEl)
                .setName('Recursive')
                .addToggle(t => t.setValue(this.recursive).onChange(v => this.recursive = v));
        }

        new Setting(contentEl)
            .addButton(btn => btn
                .setButtonText('Apply template')
                .setCta()
                .onClick(() => {
                    void (async () => {
                        btn.setButtonText('Processing...').setDisabled(true);
                        const order = [...new Set(this.template.split('\n').map(s => s.trim()).filter(Boolean))];
                        const addDate = this.addDate;
                        const recursive = this.recursive;

                        try {
                            if (this.target instanceof TFile) {
                                await this.service.processFile(this.target, order, addDate);
                                new Notice('YAML updated');
                            } else if (this.target instanceof TFolder) {
                                const res = await this.service.processFolder(this.target.path, order, addDate, recursive);
                                new Notice(`Processed: ${res.processed}, Errors: ${res.errors}`);
                            }
                            this.settings.yamlTemplate = order.join('\n');
                            this.settings.yamlAddDate = addDate;
                            if (this.target instanceof TFolder) this.settings.yamlRecursive = recursive;
                            try {
                                await this.persist?.();
                            } catch {
                                new Notice('Could not save YAML defaults for next time.');
                            }
                            this.close();
                        } catch {
                            new Notice('Error applying template');
                            btn.setButtonText('Apply template').setDisabled(false);
                        }
                    })();
                }));
    }

    onClose() {
        this.contentEl.empty();
    }
}
