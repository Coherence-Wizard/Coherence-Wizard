import { App, Plugin, normalizePath } from 'obsidian';

// Large manuscripts must not be rewritten when unrelated settings change.
export class FeatureStorage {
    readonly app: App;
    private file: string;
    private pending = Promise.resolve();

    constructor(readonly host: Plugin, name: string) {
        this.app = host.app;
        this.file = normalizePath(`${host.manifest.dir ?? this.app.vault.configDir + '/plugins/coherence-wizard'}/${name}.json`);
    }

    async loadData(): Promise<unknown> {
        await this.pending;
        const adapter = this.app.vault.adapter;
        if (!adapter || !await adapter.exists(this.file)) return null;
        return JSON.parse(await adapter.read(this.file));
    }

    saveData(data: unknown) {
        const text = JSON.stringify(data, null, 2);
        this.pending = this.pending.catch(() => {}).then(() => this.app.vault.adapter.write(this.file, text));
        return this.pending;
    }
}
