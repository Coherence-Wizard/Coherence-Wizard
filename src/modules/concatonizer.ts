import { App, getFrontMatterInfo, getAllTags, normalizePath, TFile, TFolder } from 'obsidian';

export interface MergeOptions {
    mode: 'off' | 'one' | 'any' | 'all';
    tags: string;
    nested: boolean;
    sort: 'name' | 'property';
    property: string;
    descending: boolean;
}

const normalizeTag = (tag: string) => tag.replace(/^#/, '').replace(/\/+$/, '').toLowerCase();
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function sortKey(value: unknown): string {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return '';
    const text = String(value).trim();
    if (/^\d{4}-\d\d-\d\d(?:[T ].*)?$/.test(text)) {
        const time = Date.parse(text);
        if (Number.isFinite(time)) return new Date(time).toISOString();
    }
    return text;
}

export class ConcatonizerService {
    constructor(private app: App) {}

    plan(folder: TFolder, output: string, recursive: boolean, options: MergeOptions) {
        const name = output.trim().replace(/\.md$/i, '');
        if (!name || /[\\/:*?"<>|]/.test(name) || /^\.+$/.test(name)) throw new Error('Enter a filename without a folder path.');
        const path = normalizePath(`${folder.path}/${name}.md`);
        const tags = [...new Set(options.tags.split(/[,\s]+/).map(normalizeTag).filter(Boolean))];
        if (options.mode !== 'off' && !tags.length) throw new Error('Enter at least one tag.');
        if (options.mode === 'one' && tags.length !== 1) throw new Error('Enter a single tag or switch to any or all.');
        const property = options.sort === 'property' ? options.property.trim() : '';
        if (options.sort === 'property' && !property) throw new Error('Enter a property name.');
        const rows: { file: TFile; key: string }[] = [];
        const collect = (dir: TFolder) => {
            for (const file of dir.children) {
                if (file instanceof TFolder && recursive) collect(file);
                if (!(file instanceof TFile) || file.extension !== 'md' || file.path === path) continue;
                const cache = this.app.metadataCache.getFileCache(file);
                if (options.mode !== 'off') {
                    const present = (cache ? getAllTags(cache) ?? [] : []).map(normalizeTag);
                    const matches = (tag: string) => present.some(t => t === tag || (options.nested && t.startsWith(tag + '/')));
                    if (!(options.mode === 'all' ? tags.every(matches) : tags.some(matches))) continue;
                }
                const raw: unknown = property ? cache?.frontmatter?.[property] : file.basename;
                rows.push({file, key: property ? sortKey(raw) : file.basename});
            }
        };
        collect(folder);
        rows.sort((a,b) => Number(!a.key) - Number(!b.key)
            || (options.descending ? -1 : 1) * (property && Number.isFinite(Number(a.key)) && Number.isFinite(Number(b.key))
                ? Number(a.key) - Number(b.key) : collator.compare(a.key, b.key))
            || collator.compare(a.file.basename, b.file.basename) || a.file.path.localeCompare(b.file.path));
        return { path, rows };
    }

    async combine(folder: TFolder, output: string, recursive: boolean, stripYaml: boolean, includeFilename: boolean, options: MergeOptions) {
        const {path, rows} = this.plan(folder, output, recursive, options);
        if (!rows.length) throw new Error('No matching notes.');
        if (await this.app.vault.adapter.exists(path)) throw new Error('That filename already exists. Choose another name.');
        const sections: string[] = [];
        for (const {file} of rows) {
            let text = await this.app.vault.read(file);
            if (stripYaml) text = text.slice(getFrontMatterInfo(text).contentStart);
            const relative = folder.path === '/' ? file.path : file.path.slice(folder.path.length + 1);
            sections.push((includeFilename ? `# ${relative}\n\n` : '') + text);
        }
        await this.app.vault.create(path, sections.join('\n\n') + '\n');
        return `Combined ${rows.length} notes into ${path}`;
    }
}
