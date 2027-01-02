# Coherence Wizard

## Coherence Wizard Features

Before we get into the setup, let me show you a few things you can do with the plugin.

On desktop, right-click a note or folder and choose **Coherence Wizard**. The menu shows the tools you can use on that selection. On your phone or tablet, you can use **Memory Capture** from the camera icon or the command palette.

### Book Printing

Turn a Markdown document into a printed book and have it shipped to your door. If your chapters are scattered across smaller notes, use **Merge** to put them in order first. Then open **Book Print** to lay out the cover, preview the pages and export a PDF. Printing and shipping are paid services.

### Memory Capture

Take a picture and tell the story behind it. Turn on **Immediate voice recording after photo** and your phone can start recording as soon as you take the picture. When you save, the Markdown note brings the picture, recording, transcript and summary together.

I especially like this for preserving stories from the elders in our lives. A picture of an old pocket watch tells you what it looked like. Hearing someone explain who carried it and how it came into the family gives you a story to go with it.

For a local workflow, select **Native / On-Device**. With compatible speech recognition, you can transcribe as you speak. Tap **Summarize** to generate the summary on your device. If the story needs to stay private, check that your phone’s speech recognition works offline. You can also type the story, use keyboard dictation or save the recording without a transcript.

### Local Note Editor

Use local AI to lightly copyedit a folder of notes, correct spelling and clean up formatting. Review the proposed changes in the sidebar and decide which ones to keep.

### Date Fix

Convert dates in a batch of filenames to ISO format. For example, `20221212` becomes `2022-12-12`. I use this when I import files from voice recorders that put the date in the filename as one long string of numbers.

### Merge

Combine all the notes in a folder into one note, merge notes created around the same time or bring together notes that share a tag. Match one tag, any of several tags or all of them, including subtags. Preview the order alphabetically or by a property such as `date`. You can also find duplicates and decide which ones to delete.

### Atomization

Break a long note into smaller, atomic notes. Choose where to split it using headings, dates or a divider such as `---` on a line by itself.

### YAML Templating

Apply the same set of YAML properties to a whole folder of notes at once. Add `tags` to the list, apply the template and it’ll be there the next time you open it.

### Summarizing

Use a local AI model to add a short summary to the properties of a single note or a whole batch of notes. I like being able to scan those summaries in a Bases view without opening each note.

### Categorizing

Give the local model a dictionary of your categories and what each one means. It can use those definitions to tag notes, add backlinks or move notes into folders for each category. I use this to sort voice transcripts into dreams and non-dreams.

You can also choose **Categorize → Auto rate** to rate the writing quality of a batch of notes using criteria you choose.

### Censor

Choose which words or names to cover with black blocks or replace with aliases. To reverse the censoring, choose **Reverse aliases**. This restores the first name listed for each alias in your dictionary. Black blocks can’t be reversed. I find this helpful when preparing material for public review or deciding what to share with a cloud model.

You can also have local AI rewrite a copy to remove sensitive details. Read it over before sharing, since a model can miss identifying information.

### Distill

Use local AI to pull the insights out of a personal journal entry and remove identifying details from the prose. That gives you a starting point for a blog post. Choose **Generalize** to rewrite the story or **Extract wisdom** to focus on the lessons. **Copy only** makes a copy without using AI.

Distill keeps the original properties and can include a link back to the source. Check those along with the text before publishing.

## Install

Requires **Obsidian 1.14.4 or later**. Mobile runs Memory Capture. The full toolset is available on desktop.

Install from [the Obsidian community directory](https://community.obsidian.md/plugins/coherence-wizard), or search for **Coherence Wizard** in **Settings → Community plugins → Browse**.

For manual installation:

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Coherence-Wizard/Coherence-Wizard/releases/latest), or download and extract `coherence-wizard-0.2.0.zip`.
2. Put those three files in `<your vault>/.obsidian/plugins/coherence-wizard/` (use your configured settings folder if it differs from `.obsidian`).
3. Restart Obsidian, open **Settings → Community plugins**, and enable **Coherence Wizard**.

Back up your vault and try the tools on copied notes before running bulk operations.

## Get started

Open **Settings → Coherence Wizard** to configure the tools. Use the command palette or the **Coherence Wizard** submenu in a note, folder, or editor’s right-click menu to open a tool. Review each dialog's options before running it.

**One AI connection** — Choose the provider and model once under **Settings → Coherence Wizard → AI connection**. Local Note Editor, Summarize, Categorize, ratings, AI Censor and Distill use that model. Censor’s AI mode still requires a local endpoint. Check the destination before starting a batch.

- **Ollama:** run [Ollama](https://ollama.com/) with a downloaded model. The default URL is `http://localhost:11434`.
- **Unsloth · OpenAI compatible:** start Unsloth, enter its API base URL (normally `http://127.0.0.1:8888/v1`) and API key, then click **Refresh models** and select an exact model ID. This preset supports Unsloth’s model-unload endpoint.
- **OpenAI compatible:** enter a server’s API base URL including its prefix (usually `/v1`), plus an API key if required. The plugin uses `/models` and `/chat/completions`, with bearer authentication and cancellable summarization requests.

You can enter a **Model ID** manually if model listing is unavailable. The plugin does not install servers or models. API keys are masked in settings but saved in the local plugin `data.json`, which should not be shared. File operations and short-note summary copies do not need an AI server.

The example dictionaries and folder names are generic. Replace them with your own categories and aliases in settings. In the censor dictionary, use `Example Name, Example Variant = Alias`.

**Mobile Memory Capture** — Enable Coherence Wizard in your mobile vault and run **Capture memory** from the command palette or tap the camera ribbon. You can also open it from the file menu or plugin settings. Take or choose a photo, record narration, choose an existing audio file, or type directly in the transcript. Save any combination without an AI account. The default folder is Memories. Camera, microphone, speech recognition and file format support depend on your device and permissions. On mobile, tap Transcribe to send recorded audio to your configured transcription service. Memory Capture keeps its own provider settings. A phone’s localhost address points to the phone itself.

Disable any corresponding standalone plugins to avoid duplicate controls. To import earlier Book Print projects before creating a new one, disable standalone Book Print and use **Settings → Coherence Wizard → Book Print → Import earlier data**. The resume command opens your latest project.

## Working with folders

Subfolders are excluded by default. Turn on recursive processing to include them. Back up your notes before a batch. Some tools modify existing files and there is no plugin-wide undo.

**Combine notes** keeps your source files. **Chrono merge** sends source notes to the configured trash after saving the merged output. **Smart move** moves folder contents and adds a number to conflicting filenames so existing files are preserved.

## Combining notes and using dictionaries

**Preparing a book** — Right-click a folder and choose **Coherence Wizard → Merge → Combine notes**. Filter by one tag, any listed tag, or all listed tags. Both inline and frontmatter tags count. With subtags enabled, `#writing` also matches `#writing/ideas`. Sort by name or a property such as `date` or `chapter`, then use **Preview order**. Missing values come last. Combine creates a new Markdown note and keeps all sources. Use **Book Print** on that note.

**Markdown dictionaries** — In Categorize or Censor settings, select a dictionary and use **Choose note**. Put one category per line, optionally followed by a semicolon and description, such as `Travel; journeys and destinations`. For Censor use one mapping per line, such as `Name, Variant = Alias`. Headings, blank lines and frontmatter are skipped. Linked notes are validated on selection and reread before each run. Choose **Use typed entries** to switch back. Category labels and descriptions go to the configured AI provider.

**Local AI rewrite** — Choose a local model in AI connection and edit the default prompt in Censor settings. From **Censor / alias** select **Local AI rewrite**. It sends note bodies to a loopback endpoint and writes numbered copies in a Censored folder. Use a server and model that run locally without forwarding data. Check the output before sharing. AI can miss identifiers or alter meaning.

**YAML templates** remember field order, the filename date option and whether to include subfolders. Canceling leaves your last choices intact. New `tags` fields start as empty lists and existing tag values are preserved.

## Background summarization

Open **Coherence Wizard → Summarize** from a note or folder’s context menu. Choose the summary mode, then start. The setup dialog closes and the right sidebar reveals a progress bar showing completed notes out of the batch total, saved/skipped/failed counts, the current note, and the current prompt stage. Obsidian remains usable throughout the run.

- **Add short summary** is optional and off by default under **Settings → Coherence Wizard → Summarize**, with an override in the start dialog. It adds `summary_short` alongside `summary`, with a default maximum of **10 words**. It condenses the normal summary in one additional AI request, or copies its cleaned text directly when already within the short word limit. This may use AI even when the normal summary was copied from a short body. With overwrite off, it can fill a missing `summary_short` while preserving the existing `summary`; existing fields are replaced only when overwrite is on. Both requested fields are saved together after generation succeeds. Stop, edit protection, thinking controls, and automatic unloading apply to the extra request too.
- **Main summary maximum words** and **Short summary maximum words** are editable in settings and in the batch dialog. The short-summary limit is hidden while **Add short summary** is off and retains its value when re-enabled. Defaults are **50** and **10**; enter whole numbers from **1 to 10000**. The main limit also determines whether a cleaned note body can be copied directly. Both modes enforce the final main-summary limit. `{max_words}` in prompts expands to the selected main limit; the final-stage instruction uses that limit even with older custom prompt wording.
- **Overlong responses are rewritten, never cut off.** Each generated summary can receive up to two additional rewrite requests to fit its limit. If it still does not fit, or generation fails, the note stays unchanged and the reason is shown in the sidebar. This avoids the previous behavior that sliced off the end of a short summary.
- **Failed notes** lists every failed note path and reason in the right sidebar, including after the batch finishes or the pane is closed and reopened. The list is kept for the current batch until a new batch starts or the plugin reloads.
- **Disable thinking** is on by default in **Settings → Coherence Wizard → Summarize** and can be overridden for each batch in its start dialog. It applies to summary stages and optional titles, leaving other AI tools unchanged. Ollama uses `think: false`; Unsloth uses `enable_thinking: false`; generic compatible servers use `chat_template_kwargs: {"enable_thinking": false}` (for servers such as llama.cpp). Model/server support varies: reasoning-only models may still think, and servers that reject the extension require turning this switch off. Off uses the server default. This requests less model computation, rather than simply hiding reasoning text. The normal summary of a short note still bypasses AI.
- **Stop** cancels the current model request and skips the remaining notes. Ollama and Unsloth models used by the batch are unloaded automatically. Completed summaries are kept; an interrupted summary is not saved.
- Finishing an AI batch automatically unloads its Ollama or Unsloth model without asking. Unload failures appear in the sidebar. Unsloth can refuse unloading when another chat is using the model or the API key lacks permission. Generic OpenAI-compatible APIs have no standard unload operation; the sidebar reports that memory is managed by the server. A batch that only copies text and does not generate short summaries never loads or unloads a model.
- Closing the progress pane does not stop the batch. Reopen it with **Coherence Wizard: Show summarization progress** in the command palette. Only one summarization batch runs at a time.
- Notes changed while generation is running, including unsaved edits in an open editor, are left untouched and reported in the sidebar. Run those notes again when ready.
- **One-shot** is the default for new installations and is set once on upgrading to 0.0.39; later mode choices are preserved. It starts with one generation request for the normal summary of each note requiring AI; optional short summaries and word-limit rewrites can add requests. Its editable prompt asks for direct, elegant prose without introductory phrases. Common preambles are removed and output must fit the selected main word limit (50 by default). This mode keeps filenames unchanged to avoid an extra title-generation request.
- Before either mode, the body after YAML is converted to plain text: Markdown formatting, tags, wikilinks/backlinks, embeds, comments, and standalone dates in `YYYY-MM-DD` or `YYYY-MM-DD_HHMMSS` format are removed. If the cleaned body is within the **main word limit**, it is copied into the YAML summary without AI or title generation. Ordinary Markdown links retain their visible text; wikilinks and backlinks are removed entirely. Whitespace is collapsed, the original body and other YAML fields are preserved, and empty bodies are skipped. The existing overwrite setting still applies.
- **Multi-stage prompts** keeps your existing prompts and enabled stages. These prompts and the generate-title option are hidden when one-shot mode is selected and reappear when you switch back. Set the preferred default mode and edit either prompt approach under **Settings → Coherence Wizard → Summarize**.

The desktop summarizer uses an abortable HTTP connection to the selected provider. Progress views restored outside the right sidebar are recreated on the right without interrupting the plugin-owned batch.

## Privacy and network use

AI requests send note content, filenames included in prompts, instructions, and applicable dictionary text to the **provider endpoint you configure**. The plugin requests the model list when you open AI connection or refresh models. With a local server and local models, processing stays on that computer. A remote server or cloud-backed model can send this data elsewhere; its operator controls handling and retention.

Book Print renders PDFs locally and lets you choose an export path. Printing and shipping cost money. Quotes send shipping and contact details to the configured print service. Validation and checkout also upload book PDFs. See the [Book Print project](https://github.com/Coherence-Wizard/book-print) for service details.

Memory Capture uses camera and microphone permissions when requested. Depending on the chosen provider, audio or transcripts may go to a speech service, Gemini, Groq, OpenAI or your configured server. Narration can be embedded in image metadata. Check photos before sharing. Local Note Editor sends editable text to the shared AI endpoint using the configured credentials.

Keep `data.json`, `book-print.json`, `memory-capture.json` and `local-note-editor.json` private. These files may include manuscripts, addresses, prompts, order details and credentials.

## Build and check

Use Node.js 22 or later:

```sh
npm ci
npm run lint
npm run build
npm test
```

`build` includes TypeScript checking and produces `main.js`. Tests exercise file safety, background batch lifecycle, sidebar controls, edit protection, one-shot output, and cancellation/unloading using a simulated vault and a local HTTP test server. Lint uses Obsidian's recommended rules; one advisory remains for the existing tabbed settings interface, which does not expose individual settings to Obsidian's newer settings search.

GitHub Actions checks pushes and pull requests. To release a future version, update `manifest.json`, `package.json`, the lockfile, and `versions.json`; push a tag matching the version exactly, without a `v` prefix. The release workflow checks version consistency and attaches the three installable files and a ZIP.

## Support and license


Report reproducible problems through [GitHub issues](https://github.com/Coherence-Wizard/Coherence-Wizard/issues). Use example notes and remove personal information from reports.

[MIT license](LICENSE). Coherence Wizard is an independent community project.
