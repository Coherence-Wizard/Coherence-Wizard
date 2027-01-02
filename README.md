# Coherence Wizard

Organize, summarize, split, merge, and refine notes in Obsidian. Coherence Wizard combines bulk file tools with optional AI processing through Ollama, Unsloth, and OpenAI-compatible servers.

## Install

Requires **Obsidian 1.14.4 or later**. Mobile runs Memory Capture. The full toolset is available on desktop.

Install from [the Obsidian community directory](https://community.obsidian.md/plugins/coherence-wizard), or search for **Coherence Wizard** in **Settings → Community plugins → Browse**.

For manual installation:

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Coherence-Wizard/Coherence-Wizard/releases/latest), or download and extract `coherence-wizard-0.2.0.zip`.
2. Put those three files in `<your vault>/.obsidian/plugins/coherence-wizard/` (use your configured settings folder if it differs from `.obsidian`).
3. Restart Obsidian, open **Settings → Community plugins**, and enable **Coherence Wizard**.

Back up your vault and try the tools on copied notes before running bulk operations.

## Version 0.2.0

**Mobile Memory Capture** — Enable Coherence Wizard in your mobile vault and run **Capture memory** from the command palette or tap the camera ribbon. You can also open it from the file menu or plugin settings. Take or choose a photo, record narration, choose an existing audio file, or type directly in the transcript. Save any combination without an AI account. The default folder is Memories. Camera, microphone, speech recognition and file format support depend on your device and permissions. On mobile, tap Transcribe to send recorded audio to your configured transcription service. Memory Capture keeps its own provider settings. A phone’s localhost address points to the phone itself.

**One AI connection** — Choose the provider and model once under **Settings → Coherence Wizard → AI connection**. Local Note Editor, Summarize, Categorize, ratings, AI Censor and Distill use that model. The previous shared model ID is retained. Tool-specific model overrides are ignored. Censor’s AI mode still requires a local endpoint. Check the destination before starting a batch.

**Distill** — Choose Generalize, Extract wisdom or Copy only in a single dialog. Set the default action and edit prompts under Distill. Copy only makes no AI requests. Output keeps the original frontmatter, and you can include a source link. Review personal details before sharing.

## Tools

**Preparing a book** — Right-click a folder and choose **Coherence Wizard → Merge → Combine notes**. Filter by one tag, any listed tag, or all listed tags. Both inline and frontmatter tags count. With subtags enabled, `#writing` also matches `#writing/ideas`. Sort by name or a property such as `date` or `chapter`, then use **Preview order**. Missing values come last. Combine creates a new Markdown note and keeps all sources. Use **Book Print** on that note.

**Categorize** now includes rating settings. The shared model list loads in **AI connection** and **Refresh models** checks the server again. Choose **Categorize → Auto rate** to score notes. **Distill → Extract wisdom** offers rewriting or copying. Parse and Copy has been removed.

**Markdown dictionaries** — In Categorize or Censor settings, select a dictionary and use **Choose note**. Put one category per line, optionally followed by a semicolon and description, such as `Travel; journeys and destinations`. For Censor use one mapping per line, such as `Name, Variant = Alias`. Headings, blank lines and frontmatter are skipped. Linked notes are validated on selection and reread before each run. Use **Use typed entries** to switch back. Category labels and descriptions go to the configured AI provider.

**Local AI rewrite** — Choose a local model in AI connection and edit the default prompt in Censor settings. From **Censor / alias** select **Local AI rewrite**. It sends note bodies to a loopback endpoint and writes numbered copies in a Censored folder. Use a server and model that run locally without forwarding data. Check the output before sharing. AI can miss identifiers or alter meaning.

## Integrated tools

- **Book Print** opens a Markdown note as a 6 × 9 book. Use the book ribbon or the Coherence Wizard submenu to preview, edit covers and export PDFs. The resume command opens your latest saved project. To import projects before creating any, disable standalone Book Print and use Settings → Coherence Wizard → Book Print → Import earlier data.
- **Memory Capture** opens from the camera ribbon or the submenu. Capture a photo and narration, review the transcript and save a linked note in your chosen folder. Use the image metadata command to inspect embedded text.
- **Local Note Editor** opens from a folder’s Coherence Wizard submenu. Select a provider and model in AI connection first. Review proposed changes in the sidebar before applying them. The review queue is temporary.
- **Apply YAML template** remembers the applied field order, filename date option and folder recursion. Canceling leaves the previous choices intact. New `tags` fields start as empty lists. Existing tag values are preserved.

Each feature has a tab in Settings → Coherence Wizard. Disable the corresponding standalone plugins to avoid duplicate controls.

## Get started

Open **Settings → Coherence Wizard** to configure the tools. Use the command palette or the **Coherence Wizard** submenu in a note, folder, or editor’s right-click menu to open a tool. Review each dialog's options before running it.

Configure **Settings → Coherence Wizard → AI connection**. The available providers include the following.

- **Ollama:** run [Ollama](https://ollama.com/) with a downloaded model. The default URL is `http://localhost:11434`.
- **Unsloth · OpenAI compatible:** start Unsloth, enter its API base URL (normally `http://127.0.0.1:8888/v1`) and API key, then click **Refresh models** and select an exact model ID. This preset supports Unsloth’s model-unload endpoint.
- **OpenAI compatible:** enter a server’s API base URL including its prefix (usually `/v1`), plus an API key if required. The plugin uses `/models` and `/chat/completions`, with bearer authentication and cancellable summarization requests.

You can enter a **Model ID** manually if model listing is unavailable. The selection applies to each shared tool on its next run. The plugin does not install servers or models. API keys are masked in settings but saved in the local plugin `data.json`, which should not be shared. File operations and short-note summary copies do not need an AI server.

The example dictionaries and folder names are generic. Replace them with your own categories and aliases in settings. In the censor dictionary, use `Example Name, Example Variant = Alias`.

## Tools

- **Summarizer:** runs in the background with batch progress in the right sidebar. One-shot is the default, with multi-stage prompts still available. Cleaned bodies within the configured main word limit are copied directly (50 by default). Stop cancels the batch; Ollama and Unsloth models used by the batch unload automatically.
- **Atomizer:** splits notes by headings, dates, or dividers.
- **Categorizer:** adds categories as tags or backlinks, with optional moves and copies.
- **Chrono Merge:** merges related notes, then sends source notes to the configured trash after saving the result.
- **Combine notes:** combines files into a single document.
- **Smart Move:** merges folder contents into a destination. Conflicting file names get a numeric suffix; existing destination files are preserved.
- **Date Fix:** changes filenames to a configured date format.
- **YAML Template:** applies frontmatter keys and ordering.
- **Deduplication:** finds matching files and lets you send selected duplicates to trash.
- **Categorize → Auto rate:** writes an AI-generated rating to frontmatter.
- **Censor / Alias:** a separate settings tab and context-menu entry before Distill. Choose dictionary replacement, masking or a local AI rewrite.
- **Distill:** generalize personal notes or extract wisdom using the selected AI provider; wisdom also offers copy-only mode. These tools do not guarantee anonymization; inspect their output before sharing.

**Recursive processing is off by default for every tool.** Only immediate files in the selected folder are processed unless you enable recursion. Upgrading to 0.0.37 resets older saved recursive defaults to off once; later opt-ins are preserved. Smart Move and Distill have explicit recursive toggles. The one-click dashboard, ribbon icon, command, and settings tab have been removed; individual tools remain available.

Some tools modify existing notes or previously generated output. There is no plugin-wide undo or automatic backup. Trash follows Obsidian's configured deletion preference; a failed batch can leave some operations completed.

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
