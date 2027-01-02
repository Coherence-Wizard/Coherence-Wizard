import { App, Plugin, PluginSettingTab, Setting } from 'obsidian';
import MemoryCapture from './features/memory/src/main';
import { supportLink } from './src/ui/support';

export default class MobileWizard extends Plugin {
    memory: MemoryCapture;

    async onload() {
        this.memory = new MemoryCapture(this);
        await this.memory.onload();
        this.addSettingTab(new MobileSettings(this.app, this));
        this.registerEvent(this.app.workspace.on('file-menu', menu => {
            menu.addItem(item => item.setTitle('Memory Capture').setIcon('camera').onClick(() => this.memory.capture()));
        }));
    }

    onunload() { this.memory?.onunload(); }
}

class MobileSettings extends PluginSettingTab {
    constructor(app: App, private wizard: MobileWizard) { super(app, wizard); }
    display() {
        const root = this.containerEl;
        root.empty();
        new Setting(root).setName('Memory Capture').setDesc('Save a photo, a recording or typed text. AI processing is optional. Other Coherence Wizard tools are available on desktop.')
            .addButton(b => b.setButtonText('Capture').onClick(() => this.wizard.memory.capture()));
        this.wizard.memory.display(root.createDiv());
        new Setting(root).setName('About').setHeading();
        root.createEl('p', {text: 'Coherence Wizard ' + this.wizard.manifest.version});
        supportLink(root);
    }
}
