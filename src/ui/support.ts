export function supportLink(root: HTMLElement) {
    root.createEl('a', {
        text: 'Buy me a coffee',
        href: 'https://buymeacoffee.com/rastovich',
        attr: {target: '_blank', rel: 'noopener noreferrer'}
    });
}
