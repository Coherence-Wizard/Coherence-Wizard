import { App, Modal, Notice, Setting, TFile, TFolder } from 'obsidian';
import { DistillOptions, DistillService } from '../modules/distill';
import type { CoherenceSettings } from '../types';

export class DistillModal extends Modal {
    private service: DistillService;
    private options: DistillOptions;

    constructor(app: App, private settings: CoherenceSettings, private target: TFile | TFolder) {
        super(app);
        this.service = new DistillService(app, settings);
        const mode = settings.distillMode;
        this.options = {mode, recursive: settings.generalizerRecursive, multiStage: settings.generalizerMultiStage,
            output: settings.generalizerOutputMode, suffix: this.defaultSuffix(mode), link: mode !== 'generalize'};
    }
    private defaultSuffix(mode: DistillOptions['mode']) {
        return mode === 'copy' ? '_safe' : mode === 'wisdom' ? '_wisdom' : this.settings.generalizerSuffix;
    }
    onOpen() { this.display(); }

    display() {
        const {contentEl: root, options, target} = this;
        root.empty();
        new Setting(root).setName('Distill').setHeading();
        root.createEl('p', {text: `Target: ${target.path}. Originals and previous copies are kept.`});
        new Setting(root).setName('Action')
            .setDesc('Generalize rewrites a personal story. Extract wisdom turns it into lessons. Copy only skips AI.')
            .addDropdown(d => d.addOption('generalize','Generalize').addOption('wisdom','Extract wisdom').addOption('copy','Copy only')
                .setValue(options.mode).onChange(v => {
                    options.mode = v as DistillOptions['mode'];
                    options.suffix = this.defaultSuffix(options.mode);
                    options.link = options.mode !== 'generalize';
                    this.display();
                }));
        if (options.mode !== 'copy') {
            new Setting(root).setName('AI connection').setDesc(this.settings.summarizerModel || 'Select a shared model first.');
            new Setting(root).setName('Multi-stage processing').setDesc('Summarize before rewriting.')
                .addToggle(t => t.setValue(options.multiStage).onChange(v => options.multiStage = v));
        }
        if (target instanceof TFolder) new Setting(root).setName('Include subfolders')
            .addToggle(t => t.setValue(options.recursive).onChange(v => options.recursive = v));
        new Setting(root).setName('Output folder').addDropdown(d => d.addOption('folder','Generalized subfolder')
            .addOption('same-folder','Next to original').setValue(options.output).onChange(v => options.output = v as DistillOptions['output']));
        new Setting(root).setName('Filename suffix').addText(t => t.setValue(options.suffix).onChange(v => options.suffix = v.trim()));
        new Setting(root).setName('Link to original').setDesc('Frontmatter is kept. Check for personal details before sharing.')
            .addToggle(t => t.setValue(options.link).onChange(v => options.link = v));
        new Setting(root).addButton(b => b.setButtonText('Create copies').setCta().onClick(async () => {
            const run = {...options};
            this.close();
            try {
                const result = await this.service.run(target, run);
                new Notice(`Created: ${result.processed}, skipped: ${result.skipped}, errors: ${result.errors.length}` +
                    (result.errors.length ? '\n' + result.errors.slice(0,3).join('\n') : ''), 9000);
            } catch (e) { new Notice(String(e)); }
        }));
    }
    onClose() { this.contentEl.empty(); }
}
