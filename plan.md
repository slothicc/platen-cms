# Platen CMS: An LLM-Native CMS Built on Laravel for Rust

> **Status:** Phases 1–3 complete (Phase 3, Editing Locks and Realtime, 18 Dec 2026). Phase 4 (Design System) under way: Tokens and Theming is complete (19 Dec 2026); Composition is next.
> **Starting point:** fresh Laravel for Rust 0.2 scaffold (users/cache/jobs migrations, welcome page, Inertia + React + TS + Tailwind, Postgres + Redis via `compose.yaml`).
> The previous PHP/Blade/Livewire plan is preserved in `plan.original.md` for reference.

## 1. Project Overview

* **Project Name:** Platen CMS ("Platen" for short)
* **Goal:** A self-hosted CMS framework for building cohesive, data-driven websites that can be edited **by hand or by an LLM** (directly or via MCP), with every change versioned, previewable and reversible.
* **Target Audience:** Developers and agencies building and maintaining client sites who want a structured, modern alternative to WordPress, with first-class AI-assisted editing.
* **Deployment model:** One site per install. Self-hosted only. Not multi-tenant.

### 1.1 Vision

1. **A foundation of structured, established standards, without a creative ceiling.** Pages are composed from typed primitives and patterns styled by a shared design system (design tokens), so new pages are consistent with the existing site by default. When a design calls for it, governed tiers allow art direction, custom template blocks and code blocks.
2. **Pages powered by real, editable data.** Content lives in schema-defined collections (team members, services, posts and so on). Pages *bind* to that data instead of copying it, so one edit updates every page that shows it.
3. **Live editing with rollback.** Every save is an immutable revision. Multi-document changes are grouped into changesets that can be previewed, published and rolled back as one unit.
4. **One rulebook for humans and LLMs.** The admin UI and the MCP server use the same domain actions, validation, locks and audit trail. An LLM can do anything an editor can, within the same constraints.

### 1.2 Out of Scope (for now)

* **Comments.** Most sites don't use them. They can be added later as a collection plus a public form "island" if needed.
* Multisite / multi-tenancy.
* Managed/SaaS hosting.
* Simultaneous multi-user editing of the same document (CRDT). We use single-editor locks instead (see §4.5).

## 2. Guiding Principles

* **Structured content over free-form HTML.** All content is JSON validated against a schema. Invalid writes are rejected with precise, machine-readable errors that an LLM can act on.
* **Consistent by default, creative by choice.** Tokens and patterns are the default path. Raw values, theme overrides, template blocks and code blocks are explicit, permissioned tiers, governed by a configurable design check instead of a hard ban (§4.2).
* **Nothing is destroyed.** Revisions and releases are append-only. Rollback creates new history instead of rewriting it.
* **Typed, explicit extension points over global hooks.** Extensions register blocks, collections, field types, MCP tools and listeners through named registries. There is no WordPress-style "any plugin can filter anything at runtime".
* **One consistent, professional admin UI.** Every screen is built from the shared layouts (`resources/js/layouts/`) and UI kit (`resources/js/components/ui/`) on semantic design tokens, so pages look and behave alike in light and dark mode. No one-off styling.
* **Follow the framework.** Use Laravel for Rust's conventions (see `AGENTS.md`): lean resource handlers, `src/actions/` for domain operations, workflows for long-running or human-in-the-loop processes, packages for modules.

## 3. Architecture and Technology Stack

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | **Laravel for Rust** (`laravel-rust` 0.2, Axum/Tokio) | 0.x public beta, so APIs may change. Pin the version and upgrade deliberately with the `upgrading-laravel-rust` skill. |
| Database | **PostgreSQL 18** | `jsonb` for documents/revisions, GIN indexes, built-in full-text search. |
| Admin frontend | **Inertia v3 + React 19 + TypeScript + Tailwind v4** (Vite Plus) | Admin SPA, block editor, live preview. UI kit on Radix primitives (`radix-ui`) and `lucide-react` icons; Inter self-hosted via Fontsource. |
| Public site rendering | **Static generation on publish** (§4.6) | React SSR via the Inertia SSR bundle (Node) renders published pages to HTML files. |
| Realtime | **HTTP heartbeat polling** (WordPress Heartbeat-style) | No WebSocket server. The admin polls a heartbeat endpoint that renews locks, autosaves working copies and returns pending notifications (takeover requests, agent activity). Optional upgrade: server-sent events via the framework's `EventStream`, served by the app itself (§4.5). |
| Long-running processes | **Durable workflows** (`laravel::workflow`) | Takeover requests (`wait_for` + timeout), publish pipeline, LLM review approval. |
| File storage | Local `public` disk initially, S3-compatible disk later | Framework filesystem abstraction. |
| Caching | Redis | Framework cache. |
| Queueing | Redis | Framework queues (`queue:work` already runs in `compose.yaml`). |
| Search | Framework search with the Postgres/database engine | Meilisearch/Typesense optional later. Semantic search possible later. |
| MCP | Official Rust MCP SDK (`rmcp`) | Streamable HTTP endpoint and/or stdio console command (§4.7). |
| API auth (agents) | Custom `RequestGuard` with hashed bearer tokens | As described in the framework's authentication docs. |

### 3.1 High-Level Shape

```
             ┌──────────────────────────── Laravel for Rust app ────────────────────────────┐
 Admin SPA ──┤ web routes (Inertia handlers) ─┐                                              │
 (humans)    │                                ├─► src/actions/* (domain operations) ──► Postgres
 LLM/MCP ────┤ MCP endpoint / mcp:serve ──────┘      ▲ validation · locks · revisions       │
 clients     │                                      │                                      │
             │ heartbeat endpoint ◄─► admin (lock renewal, autosave, toasts, presence)     │
             │ workflows: takeover · publish · review                                      │
             │ publish ─► render worker (Node SSR bundle) ─► storage/site/releases/<id>/   │
 Visitors ───┤ public routes ─► serve files from the current release                       │
             └──────────────────────────────────────────────────────────────────────────────┘
```

## 4. Core Concepts

### 4.1 Documents, Composition and Blocks

Everything editable is a **document** with revisions: pages, global regions (header/footer), patterns, template blocks, menus, the theme, site settings and collection records. Using one model means locking, versioning, changesets, preview and rollback work the same everywhere.

#### Composition model: primitives → patterns → pages

Big, fixed "section" blocks (a `hero` with a few settings) make sites look templated. Instead, pages are composed from **small primitives**, and the familiar big blocks are **patterns** built from them, so any design can be taken apart and reshaped.

* **Layout primitives:** `section` (full-bleed band with colour scheme, background media/gradient/video), `container`, `stack` (flex), `grid` (explicit tracks, item spans and placement per breakpoint), `layer` (overlapping/positioned children with z-order), `spacer`, `divider`.
* **Element primitives:** `heading`, `text` (rich text), `media` (image/video, art direction per breakpoint, focal point), `button`/`link`, `icon`, `shape` (SVG from the media library or sanitised inline SVG), `embed`.
* **Data binding:** any prop can show a value of the document's own record instead of a typed one (`{ "$bind": "record.tagline" }`). On a page the record is the page itself (its title, address and the fields the Pages collection gives it); in a collection template it is the record being shown. A **loop** block that repeats a template once per record (like a loop grid) comes later, so data-driven sections can have any layout, not just a stock "card grid".
* **Functional (code) blocks:** things that need real code or interactivity, such as `form`, `search`, `map`, `carousel`, `accordion`, `tabs`.

A page's content is a tree of blocks, each with props, optional bindings and a **style object** (§4.2):

```json
{
  "schema_version": 1,
  "template": "default",
  "meta": { "title": "Our Team", "description": "Meet the people behind Acme." },
  "fields": { "tagline": "Twelve people, one studio." },
  "blocks": [
    { "id": "b1", "type": "section", "props": { "scheme": "dark" },
      "style": { "base": { "paddingBlock": "token:spacing.section" } },
      "children": [
        { "id": "b2", "type": "grid", "props": { "columns": 12 },
          "children": [
            { "id": "b3", "type": "heading", "props": { "level": 1, "text": "Meet the team" },
              "style": { "md": { "gridColumn": "1 / span 7", "fontSize": "token:type.display" } } },
            { "id": "b4", "type": "media", "props": { "media_id": 42 },
              "style": { "md": { "gridColumn": "6 / span 7", "marginTop": "-6rem", "zIndex": "-1" } },
              "effects": ["parallax-slow"] },
            { "id": "b5", "type": "heading", "props": { "level": 2, "text": { "$bind": "record.tagline" } } }
          ] }
      ] }
  ]
}
```

#### Patterns

* **Patterns** are saved, reusable block subtrees (hero, pricing, feature list, team card, testimonial…). The starter theme ships a library of them.
* **Pattern parameters** expose a simple form (heading, image, CTA…) that maps into a complex composition. Content editors get easy fields while the design stays intricate, similar to Framer component variables.
* Patterns can be **synced** (edit once, update everywhere) or **detached** (copied into the page and reshaped freely).
* Patterns are a key tool for consistency when an LLM builds new pages.

#### Block registry

Each block type (primitive, functional, or template block) defines:
* `type`, `name` and an LLM-facing `description` ("grid: explicit column tracks; children are placed with gridColumn/gridRow in their style")
* a **props schema**. For code blocks the source of truth is TypeScript (zod), exported to JSON Schema at build time into `blocks.manifest.json`. Template blocks carry their schema in their document. Rust validates every write against the registry.
* optional named **variants** (style presets backed by tokens)
* whether it accepts **bindings**, **child blocks** and **effects**
* whether it needs **client-side interactivity** (hydrated as an island on the static site)
* a renderer: a React component (code blocks) or template + scoped CSS (template blocks)

#### Template blocks (custom blocks without a rebuild)

The tier that unlocks custom, signature designs, especially for LLMs, which are good at writing HTML/CSS.

* A template block is a **document** (`kind = 'block_template'`) containing a **props schema**, an **HTML template** (MiniJinja, which the framework ships) and **scoped CSS**. Publishing it registers `custom:{handle}` in the block registry while the site runs.
* Because it is a document it gets **revisions, locks, changesets and rollback**. Because it declares a props schema, its content stays **real, editable data**: humans edit it through generated forms, and props can bind to collections.
* **Rendering:** Rust renders the template with validated props and binding data, sanitises the HTML, then scopes and validates the CSS. The React renderer injects the result. Admin preview uses the same server-side render through a preview endpoint, so preview and publish match.
* **Safety:** no JavaScript and no event-handler attributes; tag/attribute allowlist (e.g. `ammonia`); CSS parsed and scoped under the block's selector (e.g. `lightningcss`), with `@import` and external `url()` disallowed (media library assets only); creation requires the `design:template_blocks` ability.
* **Interactivity** comes from attaching **effect presets** (§4.2), not from scripts.
* **Promotion path:** a template block that proves itself can be rewritten as a React code block by a developer or by Claude Code in the repo.
* Later: named **slots** so a template block can wrap child blocks.

### 4.2 Design System: Consistent by Default, Creative by Choice

Consistency comes from a strong default (tokens and patterns). Creativity comes from explicit, governed tiers above it. Because the public site is generated at publish time, styles are compiled into CSS then, so runtime design changes are **not limited to the Tailwind classes that existed at build time**.

#### Design tokens (the theme document)

```json
{
  "schemes": {
    "light": { "surface": "#ffffff", "text": "#0f172a", "primary": "#4f46e5", "muted": "#64748b" },
    "dark":  { "surface": "#0b1020", "text": "#e2e8f0", "primary": "#818cf8", "muted": "#94a3b8" }
  },
  "fonts": { "heading": { "family": "Fraunces", "source": "media:12" }, "body": { "family": "Inter", "source": "media:13" } },
  "type": { "fluid": { "min_vw": 360, "max_vw": 1440 }, "base": ["1rem", "1.125rem"], "ratio": [1.2, 1.333],
            "steps": { "display": 6, "h1": 5, "h2": 4, "h3": 3, "body": 0, "small": -1 } },
  "breakpoints": { "sm": "40rem", "md": "48rem", "lg": "64rem", "xl": "80rem" },
  "spacing": { "xs": "0.5rem", "sm": "1rem", "md": "1.5rem", "lg": "3rem", "section": "clamp(4rem, 10vw, 9rem)" },
  "radius": { "sm": "0.25rem", "md": "0.5rem", "lg": "1.5rem", "pill": "999px" },
  "shadows": { "card": "0 1px 3px rgb(0 0 0 / 0.1)", "float": "0 20px 50px -12px rgb(0 0 0 / 0.35)" },
  "gradients": { "aurora": "linear-gradient(120deg, var(--color-primary), #ec4899)" },
  "motion": { "durations": { "fast": "150ms", "slow": "600ms" }, "easings": { "out": "cubic-bezier(.16,1,.3,1)" } },
  "effects": {
    "reveal-up": { "trigger": "in-view", "from": { "opacity": 0, "translateY": "2rem" }, "duration": "slow", "easing": "out" },
    "parallax-slow": { "trigger": "scroll", "translateY": ["-10%", "10%"] },
    "hover-lift": { "trigger": "hover", "translateY": "-4px", "shadow": "float" }
  }
}
```

* Tokens compile to CSS custom properties: fluid type uses `clamp()`, and schemes become scoped variable sets.
* **Colour schemes** can be switched per section (a dark band inside a light page).
* **Fonts** are uploaded or self-hosted at publish time, with no third-party font requests.
* **Effect presets** are declarative animations and interactions, attached to blocks by name. A small effects runtime is shipped only on pages that use them, and `prefers-reduced-motion` is respected automatically.

#### Style object (per block)

```json
"style": {
  "base":  { "display": "grid", "gap": "token:spacing.md", "padding": "token:spacing.lg" },
  "md":    { "gridColumn": "2 / span 5", "marginTop": "-4rem" },
  "hover": { "transform": "translateY(-4px)" }
}
```

* Keys are **breakpoints** (`base`, `sm`…`xl`), **states** (`hover`, `focus-visible`) and `reduced-motion`. Properties come from a curated allowlist covering layout, grid/flex placement, positioning, spacing, sizing, typography, colour, borders, radius, shadows, opacity, transforms, filters, blend modes, clip-path, transitions and aspect-ratio.
* Values are **token references** (`token:spacing.lg`) or **raw CSS values**, validated by a CSS parser.
* A single **TypeScript style compiler** turns style objects into scoped CSS. It runs in the browser for admin preview and in the Node render worker at publish, so both always match. Rust validates the schema and runs the design check.
* **Theme overrides** can be set per page or per section: a partial token object applied as scoped variables. A campaign page can depart from the site theme and still inherit everything else.
* **Raw scoped CSS** per block is available as a last resort, behind the `design:raw_css` ability.

#### Design check (replaces a hard ban)

* Flags off-token colours, off-scale spacing and font sizes, failing colour contrast (WCAG), skipped heading levels, missing alt text, and more than one `h1`.
* Strictness is a setting, `design_strictness: strict | warn | off`, which can be overridden per role and per agent token:
    * `strict`: off-token raw values are rejected, unless the author has the `design:art_direction` ability;
    * `warn`: saved, with warnings returned to the editor or LLM and shown in review;
    * `off`: for experimental or showcase sites.
* Accessibility checks (contrast, alt text, headings) stay on as warnings even when strictness is `off`.

#### Creative tiers

| Tier | Who | Freedom | Consistency safeguard |
| --- | --- | --- | --- |
| Patterns + tokens | Everyone (default) | Medium | Built in |
| Primitives + style object (token refs) | Editors (design mode), LLM | High | Tokens |
| Style object raw values, theme overrides | Editors with ability, LLM | High | Design check + strictness setting |
| Template blocks | LLM, designers (with ability) | Very high, no JS | Scoped CSS, versioned, schema-backed content |
| React code blocks | Developers / Claude Code | Unlimited | Code review + rebuild |

#### Editing modes

* **Content mode** (default for Authors): edit text, media, pattern parameters and records. Layout and style controls are hidden.
* **Design mode** (Editors/Admins, or those with `design:*` abilities): tree view, primitives, style panel per breakpoint, effects, theme overrides.

#### Site guidelines

A document describing brand voice, tone, layout rules and **when to use each tier** ("prefer patterns; use template blocks for signature moments; stay on tokens unless asked for art direction"). It is exposed to LLMs as an MCP resource.

### 4.3 Collections and Data Binding

* A **collection** is a content type defined by a field schema (like WordPress custom post types + ACF, or Payload collections): Team Members, Services, Case Studies, Events.
* **Built-in collections:** Posts, Categories, Tags. The blog is "just" collections plus templates, which proves the model.
* **Field types:** text, rich text (structured JSON, e.g. TipTap/ProseMirror, never raw HTML), number, boolean, date/time, select, media, relation (one/many), repeater, group, link, JSON.
* **Records are documents**, so they get revisions, locks and changesets for free.
* **Pages have custom fields** too: the built-in `pages` collection holds their schema, edited in the same schema builder, and each page keeps its values in its content (`fields`).
* **Prop-level bindings** (`{ "$bind": "record.field" }`) read the document's own record: a page's fields, or the record a collection template shows. A later loop block (`source`, `filter`, `sort`, `limit`) repeats a template per record. Bindings are resolved at render time against *published* record content. Editing a record and publishing it re-renders every page that depends on it (§4.6).
* **Collection templates** generate pages per record (e.g. `/team/{slug}`, `/blog/{slug}`) and archive pages (`/blog`, `/blog/category/{slug}`).

### 4.4 Revisions and Changesets

* **Revision:** an immutable snapshot of one document's content plus author (`user` or `agent`), message and timestamp. Each document has `draft_revision_id` and `published_revision_id` pointers.
* **Working copy:** while a human edits, their in-progress content autosaves to a working copy (not a revision). Saving commits it as a new revision. This is what "keep my changes" uses during a takeover.
* **Changeset:** a group of revisions across documents that publish and roll back together, e.g. "Dark mode rebrand" touching the theme, header and four pages. Human edits to a single page form an implicit one-document changeset.
* **Patch format:** JSON Patch (RFC 6902) against a document's current draft. It is compact for LLMs, diffable in the UI and validated before it is applied. Full-document replacement is also allowed.
* **Rollback** of a document or a changeset creates *new* revisions with the old content and publishes them. History is never rewritten.
* **Diff view:** structural (block-level) diffs plus side-by-side visual preview of old and new.

### 4.5 Editing Locks and Takeover

**Rule:** one editor per document at a time. Locks are visible in real time and always recoverable.

#### Human ⇄ Human

1. Opening a document's editor acquires its **lock**. The editor then sends a heartbeat on an interval, which renews the lock and autosaves the working copy.
2. A second user opening the same document gets a **read-only view** with a banner ("Sam is editing this page") and a **Request to edit** button.
3. Clicking it starts a `LockTakeover` workflow. On their next heartbeat the current editor gets a **toast**: *"Alex wants to edit this page."* **Accept** / **Deny**.
4. **Accept** opens a dialog: **Keep my changes** (working copy committed as a draft revision) or **Discard my changes** (working copy dropped). The lock then transfers, and the requester's editor becomes editable on the latest draft.
5. **Deny** notifies the requester ("Sam declined your request").
6. The workflow waits with `wait_for(...).timeout(...)`. Proposed defaults (to confirm):
   * no response within **60s**: the request expires and the requester is told;
   * holder's session is **stale** (no heartbeat for about 2 min, e.g. closed laptop): the lock auto-releases and the working copy is preserved as a draft revision, so nothing is lost.

#### LLM ⇄ Human

1. An LLM starts work with `begin_session(intent)`. By default an agent session locks **everything human-editable** (pages, regions, patterns, menus, theme, records, settings, media metadata) so it can work uninterrupted.
2. For each document **currently being edited by a human**, the session sends a takeover request through the same flow. The toast reads: *"AI assistant wants to edit the site: '{intent}'"*, with Accept (then keep/discard) or Deny.
3. `begin_session` returns `pending` with the outstanding requests. The LLM polls `session_status`. Denied documents stay with the human and are **excluded** from the session, and tools touching them return a `locked_by_user` error.
4. While the session is active, any human opening an editor sees a notice: *"The AI assistant is currently editing the site (started 14:02: '{intent}')."* The view is read-only, and the agent's changes can be watched in the live preview.
5. **Admins can stop an agent session.** Its changeset is kept as a draft for review.
6. The session ends with `end_session`. Locks release and the changeset goes to publishing or review (§4.7). Sessions **expire** after a period of inactivity (each tool call is a heartbeat, proposed 10 min), so a crashed agent never holds the site hostage.

#### Implementation Notes

The transport is modelled on the **WordPress Heartbeat API**. WordPress stores a post lock as `_edit_lock` post meta (`timestamp:user_id`) and has each open editor poll every 15–60s. A lock expires about 150s after its last heartbeat. Another user sees "X is currently editing" with Go back / Preview / Take over, and takeover is immediate, with the original editor told on their next heartbeat. We keep the polling transport and lock expiry but replace instant takeover with request → accept/deny.

* **Heartbeat endpoint** (`POST /admin/heartbeat`, JSON): the admin sends `{ open_document_id, working_copy?, pending_request_ids }`. The server renews the lock, saves the working copy if changed, and returns:
    * pending takeover requests for documents this user holds;
    * status updates for requests this user sent (accepted/denied/expired);
    * lock holders for documents in view (the "who's editing" indicators);
    * active agent session notice, if any.
* **Intervals:** about 10s while editing, 2–3s while a takeover request is pending on either side, and 60s on list screens or when the tab is hidden (Page Visibility API). Toast latency is at most one interval. A handful of editors on one site makes the load negligible.
* **Lock expiry:** a lock is stale after about 2 min without a heartbeat, giving the same recovery behaviour as WordPress.
* `edit_locks` table: unique per document, plus a single site-wide lock row for agent sessions (partial unique index). Lock acquisition is a single transactional `INSERT ... ON CONFLICT`.
* Takeover and approval waits: workflows (`run.wait_for::<Decision>(token).timeout(60.seconds())`), resumed by the Accept/Deny handlers with policy checks. Polling only delivers the notification; the workflow owns the state.
* LLM agents need no push channel at all: MCP tools return lock state, and the agent polls `session_status`.
* A scheduled tick sweeps stale locks and expired agent sessions.
* **Optional upgrade (later):** an SSE stream (`laravel::http::sse::EventStream`) from the app itself for instant toasts and live preview of agent changes. It runs over plain HTTP with no extra process, with the heartbeat kept as the source of truth and fallback.

### 4.6 Publishing and Static Rendering

Publishing turns a changeset into a new **release**: a full set of static HTML files.

1. `PublishRelease` workflow is triggered by a publish, a scheduled `publish_at`, or a rollback.
2. **Resolve affected pages** using the dependency graph: page → its regions, patterns, template blocks, theme and bound collections; record → pages bound to its collection; template block or synced pattern → pages using it; theme or region → all pages.
3. **Render template blocks** in Rust (MiniJinja → sanitised HTML + scoped CSS), then **render** affected pages with React SSR using the Inertia SSR bundle (`bootstrap/ssr`), via the SSR server or a small render script run with the framework's process API. The style compiler emits each page's scoped CSS during the same pass. Unaffected pages are copied (hard-linked) from the previous release.
4. Write to `storage/site/releases/{release_id}/`: page HTML, `theme.css` (tokens, schemes, fonts), per-page CSS (style objects, theme overrides, template block CSS), the effects runtime (only if used), `sitemap.xml`, `robots.txt`, feeds and the 404 page.
5. **Atomically switch** the `current` release pointer, then purge caches.
6. Record `release_documents` (which revision of each document is in the release).

* **Serving:** the app serves public routes from the current release with strong cache headers. An optional Caddy/Nginx container can serve files directly.
* **Rolling back a release** re-points `current` to an earlier release instantly and resets `published_revision_id` pointers to match.
* **Interactivity:** blocks marked interactive (forms, search, carousels) hydrate as small islands. Effect presets use a tiny shared runtime. Everything else ships as plain HTML and CSS.
* **Previews** of drafts and changesets render client-side in the admin with the same React components. There is no static build for previews.
* **Requirement:** Node is needed at runtime for the render worker (already required for Inertia SSR).

### 4.7 LLM Integration (MCP)

The MCP server is a thin adapter over `src/actions/`, the same actions the admin handlers call.

**Transport**
* Streamable HTTP endpoint (e.g. `/mcp`) for remote clients. Verify how to mount an `rmcp` service in the framework's router.
* `mcp:serve` console command (stdio) for local clients such as Claude Code. This also works as a fallback if mounting HTTP proves awkward.

**Auth:** API tokens (hashed) with abilities (`content:read`, `content:write`, `publish`, `theme:write` and so on), issued in the admin, each tied to an agent identity so revisions show *which* agent changed what.

**Resources:** block catalogue (schemas, variants, descriptions), pattern library (with parameters), style property reference (allowlist, breakpoints, states), effect presets, theme tokens, site guidelines (including creative-tier guidance), site map / page tree, collection schemas.

**Tools (initial set)**

| Tool | Purpose |
| --- | --- |
| `get_site_overview` | Pages, collections, theme summary, active locks/sessions |
| `list_block_types` / `get_block_type` | Registry with JSON Schemas |
| `get_document` / `list_documents` | Read pages, regions, patterns, records |
| `query_collection` | Filtered/sorted record reads |
| `begin_session` / `session_status` / `end_session` | Locking lifecycle (§4.5) |
| `create_document` | New page/record/pattern from content |
| `apply_patch` | JSON Patch against a draft, validated, returns errors with JSON pointers |
| `update_theme` | Token changes (validated) |
| `list_patterns` / `create_pattern` | Pattern library, including parameters |
| `create_template_block` / `update_template_block` | Custom blocks (props schema + template + scoped CSS). Requires `design:template_blocks` |
| `check_design` | Run the design check on a document or changeset. Returns warnings/errors with JSON pointers |
| `define_collection` / `update_collection` | Schema changes (permission-gated) |
| `upload_media` / `search_media` | Media library |
| `validate` | Dry-run validation without saving |
| `preview_url` | Signed preview link for the session's changeset |
| `list_revisions` / `diff` / `rollback` | History |
| `publish` | Publish the changeset (subject to approval setting) |
| `screenshot` *(later)* | Rendered screenshot of a preview at a given breakpoint, so the LLM can check its design visually (needs headless Chromium) |

**Publish approval setting** (`settings.ai_publish_mode`):
* `auto`: `end_session` / `publish` publishes immediately.
* `require_approval`: the changeset moves to `pending_review`. Reviewers are notified (toast + optional mail). The review screen shows visual and structural diffs. **Approve** publishes. **Reject** with a note leaves the changeset open, and the LLM can read the note via `get_changeset` and revise. Implemented as a workflow waiting on the reviewer's decision.

### 4.8 Extensibility (Plugin System)

A layered model that fits Laravel for Rust's opinionated structure while keeping WordPress's "add capabilities without touching core" benefit:

| Layer | Use for | Mechanism |
| --- | --- | --- |
| **1. Declarative** (most needs) | New collections, fields, blocks, patterns, templates | Schemas + React components in the app. Collections can be defined from the admin or by an LLM. |
| **2. Modules** (deep integration) | Routes, migrations, jobs, admin pages, new field types, data-binding sources, MCP tools | **Laravel for Rust packages**: Cargo crates with a `ServiceProvider` (routes, middleware, events, commands, schedule, migrations, Vite assets), plus registration into CMS registries (blocks, collections, field types, MCP tools, binding sources). Compile-time and type-checked. Installing one means adding the crate and rebuilding, which is fine for self-hosted installs. |
| **3. Events and webhooks** (integrations) | CRM sync, notifications, search indexing, deploy hooks | Typed domain events (`DocumentPublished`, `ReleaseActivated`, `RecordUpdated`…) with app/package listeners. Outbound signed webhooks via the queue. |

**Why not WordPress-style hooks and filters:** they allow arbitrary runtime mutation with no contracts, which is what makes WordPress sites hard to reason about. Here, extension points are **named, typed and documented**, events are *notifications after the fact* (not filter chains), and rendering stays a pure function of published content plus theme.

**Deferred:** runtime-installable sandboxed plugins (WASM, e.g. Extism). Revisit only if third parties need to install plugins without rebuilding.

## 5. Feature Set

* **Content:** pages (block editor), posts (built-in collection), custom collections, patterns, global regions, templates, drafts, autosave (working copies), revisions, scheduling (`publish_at`), slugs/permalinks, redirects.
* **Design:** composition from primitives, pattern library with parameters, theme tokens (colour schemes, fluid type, motion, gradients, self-hosted fonts), per-block style objects with breakpoints and states, theme overrides per page or section, effect presets, template blocks, design check with strictness setting, content/design editing modes, site guidelines.
* **Media:** library (upload, folders, search, alt text/captions, focal point), responsive image variants generated on the queue, basic crop/resize/rotate.
* **Navigation:** menus as documents (nested items linking to pages/records/URLs).
* **Users and roles:** Administrator, Editor, Author, Viewer (policy-based). Agent identities with API tokens and abilities. Profile management.
* **Editing collaboration:** locks, presence, takeover requests, agent sessions (§4.5).
* **Publishing:** changesets, review/approval, releases, instant rollback (§4.4, §4.6).
* **LLM/MCP:** tools, resources, approval setting (§4.7).
* **SEO:** meta title/description, Open Graph images, canonical URLs, sitemap, robots, redirects, structured data on blocks where relevant.
* **Search:** site search (Postgres full-text via framework search) exposed as an interactive island. Admin search across documents.
* **Settings:** site identity (title, tagline, logo, favicon), timezone, homepage selection, media sizes, permalink patterns, `ai_publish_mode`, lock/session timeouts. Stored as a versioned settings document.

## 6. Development Plan: Phases and Modules

Milestones: **M1** after Phase 5 (a human can build, publish and roll back a page). **M2** after Phase 7 (an LLM can build and evolve a site via MCP).

### Phase 1: Foundations ✅

* **Module:** Setup and Core
    * [x] Agree domain layout within the skeleton. Agreed: `src/models` (model + policy + factory per file), `src/actions/{content,publishing,locking,agents}` for domain operations, `src/workflows`, `src/jobs`, created as each phase needs them rather than as empty folders. HTTP handlers stay flat and resource-oriented in `src/http/handlers/`. **Every CMS screen lives under `/admin`** so the published site owns all other paths.
    * [x] Authentication pages (login with throttling and "keep me signed in", logout, forgot/reset password) and roles/policies (`Role` enum on `users`, `UserPolicy`; admins manage users, can't demote or remove themselves, so a site always keeps an admin)
    * [x] Users admin (invite by email with a set-your-password link, edit, change role, remove) and profile page (details + password change). `user:create` console command for the first administrator
    * [x] Admin shell layout (Inertia): sidebar navigation (role-aware), mobile nav sheet, user menu with light/dark/system appearance, dashboard, toast system (server flashes via `crate::http::toast`, client `toast.show()` with optional actions for later takeover prompts)
    * [x] Enable Inertia SSR build (`build:ssr`) and add the Node process to `compose.yaml` (`ssr` service under the `ssr` profile, sharing the app's network because the framework calls `127.0.0.1:13714`)
    * [x] CI: `cargo test`, `cargo clippy`, `cargo fmt --check`, `npm run types:check`, `npm run check` (already in `.github/workflows/ci.yml` from the scaffold)

### Phase 2: Content Core

* **Module:** Documents and Revisions ✅
    * [x] Migrations and models: `documents` (UUID keys, slug unique per kind), `revisions` (append-only, numbered per document), `working_copies` (one per document, owned by the editing user until Phase 3 adds `lock_id`). `collection_id`, `published_content`, `publish_at` and `deleted_at` are added by the modules that use them
    * [x] Actions in `src/actions/content.rs`: create document (with revision 1), autosave working copy, commit revision (row-locked, skips unchanged content, rejects stale bases with a `409 StaleRevision`), history, and changes as an RFC 6902 JSON Patch (`json-patch` crate)
    * [x] Admin Pages section: list, create (title + auto-filled address), page overview with history, and a version screen showing its changes and content. Autosave/commit endpoints arrive with the Page Editor, which is their first client
* **Module:** Block Registry and Primitives ✅
    * [x] Block definition format: `defineBlock` in `resources/js/blocks/define.ts` (zod props, LLM-facing description, variants as style presets, children/bindings/effects/interactive flags, intrinsic style derived from props). One folder per block with `schema.ts` + `Block.tsx`
    * [x] `npm run blocks:manifest` (also run by `npm run build`) writes `resources/blocks.manifest.json`: props as JSON Schema plus the style allowlist. Rust embeds it at compile time (`src/blocks`) and validates every committed revision of page/pattern/region documents: envelope, types, props, variants, nesting, unique ids, style. CI fails if the manifest is stale
    * [x] Layout primitives: section (scheme + gradient), container, stack, grid (one column below md, explicit tracks above), layer, spacer, divider
    * [x] Element primitives: heading, text (ProseMirror JSON rich text), media (image or video from the library, focal point), button (primary/secondary/link variants), icon (Lucide), shape (preset SVGs), embed (YouTube/Vimeo via privacy-friendly players)
    * [x] Style object: breakpoints/states/reduced-motion keys, property allowlist, `token:group.name` refs → CSS variables, and raw values checked by the same strict scanner in Rust and TypeScript (no `;{}<>\!@`, comments, `url()`, or unbalanced brackets/quotes). TypeScript compiler merges intrinsic < variant < author styles into `[data-block]`-scoped CSS. Default tokens (fluid type scale, schemes) stand in until the Phase 4 theme document
    * [x] Isolated iframe preview with desktop/tablet/mobile widths on the version screen; invalid or unknown blocks render as labelled placeholders
* **Module:** Page Editor ✅
    * [x] Block tree editor (add/reorder/nest/remove, props forms generated from schemas, variants picker): full-screen editor at `/admin/pages/{id}/edit` with a drag-and-drop outline, a block picker that only offers blocks allowed at the insertion point, an inspector generated from each block's zod schema (`.meta({ widget })` hints for rich text, icons, schemes, gradients), TipTap rich text limited to the text block's schema, and undo/redo
    * [x] Style panel per breakpoint/state (design mode) and content mode for Authors: Admins and Editors design; Authors may change props and page meta only, enforced on commit by comparing the layout (template, tree, types, variants, styles, effects) with the base revision (`LayoutLocked`, 403)
    * [x] Live preview pane using the same block components and style compiler, with click-to-select and outlines
    * [x] Page meta (title, slug, SEO fields, template): title and address save straight away (`PUT /admin/pages/{id}`); template and meta (`resources/js/blocks/page.ts`) live in the content, are exported in the manifest and validated in Rust
    * [x] Autosave to the working copy about 1.5s after each change (`PUT .../working-copy`, 409 on a stale base); "Save version" commits with an optional message (`POST .../revisions`), and content errors come back keyed by path and are shown on the block they belong to. Content bodies are read raw, because the input middleware trims strings and would eat spaces in rich text
    * [x] Page-builder interactions: resizable side panels; a Blocks tab of draggable tiles beside the Outline; drag blocks onto the canvas, with a drop line, or move them by the toolbar's grip; a toolbar on the selected block (move, select parent, add, duplicate, remove); inline editing of headings, button labels and rich text on the canvas; a visual Style tab (typography, background, spacing, size, border, effects) with theme swatches, sliders with units and linked side boxes. Style values follow the previewed device desktop-first (tablet and mobile inherit and may override), translated to the mobile-first style object; raw properties live under Advanced
    * [x] Richer fields: searchable visual pickers for icons and shapes; a link picker that searches the site's pages and the page's anchors and accepts typed addresses (also used for rich-text links); block `anchor`s rendered as the block's `id` and validated unique in Rust; blocks declare which Style tab sections suit them (`styles` in `defineBlock`)
* **Module:** Collections
    * [x] `collections` schema definitions and field types (schema builder at `/admin/collections`; records validated in Rust, relations checked against their collection)
    * [x] Record editor generated from the collection schema
    * [x] Built-in Posts, Categories, Tags collections (`core`, so they can't be deleted)
    * [x] Prop-level `$bind` references to the document's own record, resolved in preview. The first `repeat` block was removed: a loop block that repeats a collection template per record comes with templates
    * [x] Custom fields for pages: a core `pages` collection holds the schema; values live in the page's content, are edited in the editor's Page panel and validated in Rust; page props bind to them
* **Module:** Media
    * [x] Upload to `public` disk, media table, library UI (search, kind filter, alt text, caption, focal point)
    * [x] Media picker for media fields and props (choose or upload), media blocks render library files in preview
    * [x] Image variants job: JPEG (or PNG with transparency) copies at 640/1024/1600/2400px wide, EXIF orientation applied, offered in `srcset`

### Phase 3: Editing Locks and Realtime ✅

Covers pages and collection records.

* [x] `edit_locks` (one per document, held by a user; agents and the site-wide lock come in Phase 7) + `lock_requests`. Actions in `src/actions/locking.rs`: acquire (opening an editor), heartbeat, release (leaving it), request, answer, expire, sweep. Every write to a document's content (autosave, save version, page title/address, record save) takes the lock first, so the actions enforce it for humans and, later, agents (`Locked`, 423). Lock changes serialise on the document's row
* [x] Heartbeat endpoint (`POST /admin/heartbeat`: renews the tab's lock; answers with its lock state, who is editing watched documents, requests to answer and news of requests sent) + `useHeartbeat` client hook: 2.5s while a request waits on either side, 10s while editing or watching, 60s on lists or in a hidden tab, and an immediate beat when the tab comes back. Autosave also renews the lock; a 423 from it reloads the editor read-only
* [x] "Who's editing" indicators on the Pages and record lists, the page overview, and the editors
* [x] Read-only mode: the page editor shows a preview of the page (with the holder's unsaved changes) and the record form is disabled, under a banner with "Request to edit"; when the holder leaves, "Start editing"
* [x] `LockTakeover` workflow (`locking.takeover`): waits 60s for an answer, then expires the request. Answers are applied straight away by the handler (`PUT /admin/lock-requests/{id}`), so both sides see them on their next beat, and resume the workflow to end it
* [x] Toasts delivered via heartbeat ("Hand over…" / "Keep editing") and the keep/discard dialog. Keeping saves the working copy as a version; changes that aren't valid yet stay as the working copy, and the new editor carries on from them. The requester's editor opens as soon as the lock is theirs
* [x] Stale locks (no heartbeat for 2 min) pass on when someone else opens the document, and a scheduled sweep (every minute) ends the rest, saving the quiet editor's working copy as a version first. Leaving the editor releases the lock but keeps the working copy. The app container now also runs `schedule:work` (plus `workflow:recover` and `workflow:prune`); rebuild the image (`docker compose up -d --build`) to pick it up

### Phase 4: Design System

* **Module:** Tokens and Theming
    * [x] Theme document + tokens editor with live preview. One `theme` document, created from `resources/theme.default.json` (shared by Rust and the admin) the first time an editor opens **Design → Theme**; saved like any document (lock, autosave, versions, history), gated by `design`. `src/theme.rs` validates it (names blocks rely on, every scheme answers every colour, safe CSS values, growing breakpoints) with JSON-pointer errors. The editor (`/admin/theme`) has tabs for colours and schemes, fonts and the type scale, spacing, radius and shadows, widths and breakpoints, gradients and motion, beside a preview that redraws as tokens change, in any scheme and at three widths. Page editors, the style panel and pickers now read the saved theme instead of defaults (`TokensProvider`). JSONB doesn't keep key order, so the default scheme is the one named `light` and token lists show the default names first
    * [x] Token → CSS pipeline: custom properties, colour schemes, fluid type (`clamp()`), breakpoints, motion, gradients. Wired into Tailwind v4 `@theme` for code blocks. `tokensCss` compiles every group to custom properties (`--group-name`, schemes as `[data-scheme]` overrides) and previews compile style objects against the theme's breakpoints. `tailwindThemeCss` emits the `@theme` block (Tailwind's own palette and scales cleared, so `bg-primary`, `p-md`, `text-h1` draw on the tokens only), checked against Tailwind's compiler. Publishing (Phase 5) writes both into `theme.css`, `tokensCss` last so scheme overrides win
    * [x] Self-hosted fonts (upload to media library, emitted at publish). The library accepts `.woff2` and `.woff` as a `font` kind (detected from the file's bytes, filed as `font/woff2` or `font/woff`). Each font in the theme is `{ stack, family, source, weight }`: fallback stack, plus an optional media file served as `family` (weight `400` or a variable-font range like `100 900`); the theme can only save with `source` pointing at a font in the library. `fontStack` puts the family first in `--font-*` (and so Tailwind's `font-*`), and `fontFaceCss` emits the `@font-face` rules for previews and for publishing to copy the files and write into `theme.css` (Phase 5). Theme schema version 2; a migration rewrites saved themes and working copies from version 1
    * [x] Section/page theme overrides. A page sets `theme` in its content and a `section` block sets `theme` on itself (blocks opt in with `accepts.theme`): a partial theme of colours per scheme, fonts (a new fallback stack, not a new file), the type scale, and spacing, radius, shadow, gradient, container, duration and easing. Breakpoints can't change for part of a page. Rust checks it with the same rules as the theme (`validate_overrides`, JSON-pointer errors), and it counts as layout, so content-mode editors can't change it. `overrideCss` scopes the changes to the page (`.pb-root`) or the block (`[data-block]`): colours follow the scheme in force and keep the site's value in schemes the override leaves out, and gradients and other tokens built from colours are declared again in the scope so they follow. The page panel and a section's Advanced tab edit them, shown against the site's values; previews and revisions apply them. Publishing (Phase 5) writes the same CSS per page
    * [x] Effect presets + effects runtime (in-view, scroll, hover; `prefers-reduced-motion`). The theme (schema version 3, migrated) gains `effects`: named presets with a trigger, `from`/`to` states (opacity, move, scale, rotate, blur, and a theme shadow on hover) and a theme duration and easing, validated in Rust. A block lists the presets it uses in `effects` (designers only, part of the layout lock) and renders `data-effect`. `effectsCss` compiles presets to CSS: everything sits inside `prefers-reduced-motion: no-preference`; in-view blocks start hidden only where `scripting` is enabled; hover is pure CSS; scroll uses native `animation-timeline: view()` and is simply absent where that isn't supported. `effectsScript` is the whole runtime (about 600 bytes): one `IntersectionObserver` that sets `data-in-view`, with a fallback that shows everything. Checked in Chrome: reveal, hover and scroll-linked motion. The theme editor's Effects tab edits presets and plays each one on a sample box; the Advanced tab of a block that takes effects switches them on. The page editor canvas shows blocks at rest rather than hidden. Publishing (Phase 5) inlines the CSS in `theme.css` and the script only when the theme has an in-view effect. Which presets exist isn't checked against pages yet, so an unknown name is ignored at render and flagged in the inspector; Design Governance covers that
    * [x] Block variants backed by tokens. A variant is a named style preset whose values are `token:` references, so editing the theme restyles every block that uses it. Beyond the button's primary/secondary/ghost/link, heading (display, eyebrow), text (lead, small), section (subtle, compact, bordered), stack (card, outlined), media (rounded, circle, framed), divider (strong, accent, dashed) and icon (primary, muted, badge) now offer variants; the first of each is the block's own look and changes nothing. `variants.test.ts` guards every built-in: each variant (and each block's own style) compiles, uses only tokens the default theme has, carries no raw colours, and every variant has a label and a description, since the list is what an LLM picks from. Rust accepts only the manifest's variant names. The variant picker (design mode) shows the description; the theme editor's sample page uses variants, so a token edit visibly restyles them. Variants are still defined in code per block: variants that a theme or pattern defines come with Design Governance
* **Module:** Composition
    * [x] Patterns (synced/detached) with pattern parameters. A pattern is a `pattern` document holding one root block whose props may be `{ "$param": "handle" }`, plus `parameters` (collection-style fields, limited to text, rich text, number, yes/no, date, single choice, single media and link), `defaults`, a `category` and a `description`; it is edited in the page editor (`/admin/patterns`, designers only) with a settings panel for its name, handle, parameters and defaults, and a "use a parameter" control beside each prop. A page uses one as a synced `pattern` block `{ pattern, values }`: which pattern is layout (locked to authors), the values are content (authors fill them in). Rust (`blocks::expand`, `src/blocks/pattern.rs`) and the editor (`blocks/patterns.ts`) expand it the same way: the root keeps the instance's id, descendants get `{instance}__{id}`, a prop with no value falls back to the pattern's default or the block's own. Saving a page checks each instance's values against the parameters, and the expanded blocks against the block schemas, reporting at `/blocks/N/props/values`. "Add as blocks" and "Detach from pattern" copy the expansion onto the page with fresh ids. Patterns can't nest or set anchors; `$bind` inside one reads the page it ends up on. The editor's Patterns tab groups them by category; a pattern in use can't be removed. Limits: instances follow a pattern's latest saved version (publishing, Phase 5, will pin what was published), and "used on" looks at each page's latest saved version only.
    * [x] Starter pattern library: hero variants, feature list, card grid, pricing, CTA, FAQ, team card, testimonial, logo wall. Eleven pattern documents in `resources/patterns/*.json` (hero centered, split with image and gradient; feature list; card grid; pricing table; call to action; FAQ; team card; testimonial; logo wall), each built from the theme's tokens, variants and colour schemes, so they follow the site's theme. They are embedded in the binary and added from **Design → Patterns → Add starter patterns** (`POST /admin/patterns/starters`, designers only), which adds only the ones whose handle the site doesn't have, so it never overwrites one that was changed; after that they're ordinary patterns to edit, rename or remove. Patterns have no repeater, so the multi-item ones have a fixed number of items (three features, cards or plans, four questions, six logos) with a parameter for each part; a site that needs more edits the pattern. The card patterns (team card, testimonial) are meant to sit inside a grid. Every starter is validated as a pattern, and a page using all of them with no values filled in is saved in a test. The FAQ is a plain list until the accordion block exists.
    * [ ] Functional blocks: form, search, map, carousel, accordion, tabs
    * [ ] Global regions (header, footer) and templates, including a template per collection whose props bind to the record it shows
    * [ ] Loop block: repeats a collection template once per record, with filter, sort and limit
    * [ ] Menus
* **Module:** Design Governance
    * [ ] Design check (off-token values, contrast, heading order, alt text) with JSON-pointer results
    * [ ] `design_strictness` setting (strict/warn/off) with per-role and per-token overrides; `design:*` abilities
    * [ ] Raw scoped CSS per block (`design:raw_css`)
    * [ ] Site guidelines document (including creative-tier guidance)
* **Module:** Template Blocks
    * [ ] `block_template` documents: props schema + MiniJinja template + scoped CSS
    * [ ] Rust render pipeline: template render → HTML sanitiser (allowlist) → CSS parse/scope/validate
    * [ ] Dynamic registration as `custom:{handle}` in the block registry. Preview endpoint for the admin
    * [ ] Template block editor (code editor with live preview + generated props form)
    * [ ] Effects attachable to template blocks

### Phase 5: Publishing and Static Rendering

* [ ] `releases`, `release_documents`, `document_dependencies`
* [ ] Dependency graph maintenance on save
* [ ] Render worker using the SSR bundle (pages + style compiler CSS). Template blocks rendered in Rust first. `PublishRelease` workflow
* [ ] Atomic `current` switch. Public route serving with cache headers
* [ ] Sitemap, robots, feeds, 404, redirects
* [ ] Interactive islands (search, forms) hydration
* [ ] Scheduled publishing (`publish_at`) via the scheduler
* [ ] Release history + instant release rollback UI
* [ ] **M1 reached**

### Phase 6: Changesets, Review and Rollback

* [ ] `changesets` + `changeset_items`. Group edits across documents
* [ ] JSON Patch application with validation and pointer-level errors
* [ ] Changeset preview (signed preview URLs)
* [ ] Structural + visual diff views
* [ ] Review workflow (`pending_review` → approve/reject with note)
* [ ] Document- and changeset-level rollback

### Phase 7: LLM Integration (MCP)

* [ ] API tokens + `RequestGuard` + abilities. Agent identities in the admin
* [ ] `agent_sessions` + site-wide lock. Human takeover requests from agents. "AI is editing" notices. Admin "stop session"
* [ ] MCP server (`rmcp`): stdio `mcp:serve` command, then the streamable HTTP endpoint
* [ ] Resources: block catalogue, pattern library, style reference, effects, theme, guidelines, page tree, collection schemas
* [ ] Tools listed in §4.7 (design check results returned with every write)
* [ ] `ai_publish_mode` setting (auto / require approval) wired to the review workflow
* [ ] End-to-end test: an LLM builds a multi-page site with a team collection, an art-directed hero (overlapping grid + parallax) and a custom template block, then restyles it, then rolls back
* [ ] *(Optional)* `screenshot` tool via headless Chromium for visual self-checking
* [ ] **M2 reached**

### Phase 8: Extensibility

* [ ] CMS registries (blocks, collections, field types, binding sources, MCP tools) exposed to packages
* [ ] Domain events catalogue + outbound signed webhooks
* [ ] Example module package (e.g. "Events" collection + calendar block + MCP tool)
* [ ] Extension development guide

### Phase 9: Polish, Hardening and Deployment

* [ ] Site + admin search
* [ ] Settings screens
* [ ] Security review (CSRF, policies on every action, token abilities, rate limiting on login and MCP, upload validation, CSP for the public site)
* [ ] Performance (query indexes, render concurrency, caching)
* [ ] Accessibility pass on starter blocks and admin
* [ ] Backups (Postgres + storage) and restore docs
* [ ] Production `compose.yaml` / deployment guide (app, queue worker, SSR/render worker, Postgres, Redis, optional Caddy)
* [ ] Documentation: install, editing, theming, blocks, collections, MCP setup, extensions

## 7. Database Schema (Conceptual, PostgreSQL)

```sql
-- users: from the scaffold, plus role
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'editor'; -- admin, editor, author, viewer

CREATE TABLE api_tokens (
    id            BIGSERIAL PRIMARY KEY,
    name          TEXT NOT NULL,                -- e.g. "Claude (site builder)"
    created_by    BIGINT REFERENCES users(id) ON DELETE SET NULL,
    token_hash    TEXT NOT NULL UNIQUE,         -- SHA-256 of the bearer token
    abilities     JSONB NOT NULL DEFAULT '[]',  -- ["content:write","publish",...]
    last_used_at  TIMESTAMPTZ,
    expires_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE collections (
    id             BIGSERIAL PRIMARY KEY,
    handle         TEXT NOT NULL UNIQUE,        -- "team", "posts"
    name           TEXT NOT NULL,
    schema         JSONB NOT NULL,              -- field definitions
    schema_version INT NOT NULL DEFAULT 1,
    route_pattern  TEXT,                        -- "/team/{slug}" (optional)
    source         TEXT NOT NULL DEFAULT 'app', -- core | app | package
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE documents (
    id                    UUID PRIMARY KEY,
    kind                  TEXT NOT NULL,        -- page | record | region | pattern | block_template | menu | theme | settings | guidelines
    collection_id         BIGINT REFERENCES collections(id) ON DELETE RESTRICT, -- for records
    slug                  TEXT,
    title                 TEXT NOT NULL,
    draft_revision_id     BIGINT,
    published_revision_id BIGINT,
    published_content     JSONB,                -- denormalised for fast binding queries
    publish_at            TIMESTAMPTZ,
    created_by            BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at            TIMESTAMPTZ
);
CREATE UNIQUE INDEX documents_slug_unique ON documents (kind, collection_id, slug) WHERE deleted_at IS NULL;
CREATE INDEX documents_published_content ON documents USING GIN (published_content);

CREATE TABLE revisions (
    id             BIGSERIAL PRIMARY KEY,
    document_id    UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    number         INT NOT NULL,
    content        JSONB NOT NULL,
    schema_version INT NOT NULL,
    author_type    TEXT NOT NULL,               -- user | agent
    author_id      BIGINT NOT NULL,             -- users.id or api_tokens.id
    changeset_id   BIGINT,
    message        TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, number)
);

CREATE TABLE working_copies (
    document_id      UUID PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- the editor; only the lock holder writes
    base_revision_id BIGINT NOT NULL REFERENCES revisions(id),
    content          JSONB NOT NULL,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE changesets (
    id               BIGSERIAL PRIMARY KEY,
    title            TEXT NOT NULL,
    intent           TEXT,
    status           TEXT NOT NULL DEFAULT 'open', -- open | pending_review | published | rejected | discarded
    author_type      TEXT NOT NULL,
    author_id        BIGINT NOT NULL,
    agent_session_id BIGINT,
    reviewed_by      BIGINT REFERENCES users(id),
    review_note      TEXT,
    release_id       BIGINT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE changeset_items (
    changeset_id     BIGINT NOT NULL REFERENCES changesets(id) ON DELETE CASCADE,
    document_id      UUID NOT NULL REFERENCES documents(id),
    base_revision_id BIGINT REFERENCES revisions(id),
    revision_id      BIGINT NOT NULL REFERENCES revisions(id),
    PRIMARY KEY (changeset_id, document_id)
);

CREATE TABLE agent_sessions (
    id               BIGSERIAL PRIMARY KEY,
    api_token_id     BIGINT NOT NULL REFERENCES api_tokens(id),
    intent           TEXT NOT NULL,
    status           TEXT NOT NULL,             -- pending | active | ended | expired | stopped
    changeset_id     BIGINT REFERENCES changesets(id),
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at         TIMESTAMPTZ,
    stopped_by       BIGINT REFERENCES users(id)
);

-- As built in Phase 3, for human editors. Phase 7 adds the agent holder, the site-wide lock and agent requesters.
CREATE TABLE edit_locks (
    id               BIGSERIAL PRIMARY KEY,
    document_id      UUID NOT NULL UNIQUE REFERENCES documents(id) ON DELETE CASCADE,
    user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    acquired_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    heartbeat_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lock_requests (
    id              BIGSERIAL PRIMARY KEY,
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    lock_id         BIGINT NOT NULL,             -- not a foreign key: the answer outlives the lock
    requester_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status          TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | denied | expired | cancelled
    resolution      TEXT,                       -- keep | discard
    workflow_run_id TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at     TIMESTAMPTZ
);

CREATE TABLE releases (
    id           BIGSERIAL PRIMARY KEY,
    status       TEXT NOT NULL,                 -- building | live | superseded | failed
    trigger      TEXT NOT NULL,                 -- changeset | schedule | rollback
    changeset_id BIGINT REFERENCES changesets(id),
    path         TEXT NOT NULL,
    created_by_type TEXT NOT NULL,
    created_by_id   BIGINT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    activated_at TIMESTAMPTZ
);

CREATE TABLE release_documents (
    release_id  BIGINT NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id),
    revision_id BIGINT NOT NULL REFERENCES revisions(id),
    output_path TEXT,
    PRIMARY KEY (release_id, document_id)
);

CREATE TABLE document_dependencies (
    document_id              UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    depends_on_document_id   UUID REFERENCES documents(id) ON DELETE CASCADE,
    depends_on_collection_id BIGINT REFERENCES collections(id) ON DELETE CASCADE
);

CREATE TABLE media (
    id          BIGSERIAL PRIMARY KEY,
    disk        TEXT NOT NULL,
    path        TEXT NOT NULL,
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL,
    size        BIGINT NOT NULL,
    width       INT,
    height      INT,
    alt         TEXT,
    caption     TEXT,
    focal_point JSONB,
    variants    JSONB NOT NULL DEFAULT '{}',
    folder      TEXT,
    uploaded_by_type TEXT NOT NULL,
    uploaded_by_id   BIGINT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE redirects (
    id         BIGSERIAL PRIMARY KEY,
    from_path  TEXT NOT NULL UNIQUE,
    to_path    TEXT NOT NULL,
    status     SMALLINT NOT NULL DEFAULT 301,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE webhooks (
    id          BIGSERIAL PRIMARY KEY,
    url         TEXT NOT NULL,
    events      JSONB NOT NULL,
    secret_hash TEXT NOT NULL,
    active      BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Settings, theme, menus, regions, patterns, template blocks and guidelines are `documents` rows (versioned), so there is no separate `options` table. A template block's `slug` is its registry handle (`custom:{slug}`).

## 8. Block and Theme Development Guide (Conceptual)

There are three ways to add a new design element. Prefer the lowest that works:

1. **Pattern** (no code): compose primitives in the editor or via MCP, expose pattern parameters, save to the library.
2. **Template block** (no rebuild): props schema + MiniJinja template + scoped CSS, created in the admin template editor or via `create_template_block`. No JavaScript; use effect presets for motion.
3. **Code block** (rebuild): for real interactivity or complex logic.
    * Lives in `resources/js/blocks/{block-name}/` with `schema.ts` (zod props schema, variants, description, flags) and `Block.tsx` (component).
    * Components receive validated props, resolved bindings, child blocks and a compiled `className` from the block's style object. Internally they style with token-backed Tailwind utilities and variant maps.
    * A build step collects all code block schemas (app + packages) into `blocks.manifest.json` for the Rust validator and the MCP block catalogue.

* **Block schema changes** bump the block's version and include a content migration (old props → new props), applied lazily on read and eagerly via a console command. Template blocks version through their document revisions.
* A **starter theme** = default tokens + guidelines + header/footer regions + pattern library + optional template blocks. "Themes" are exportable/importable bundles of these documents (JSON), not code folders.

## 9. Extension Development Guide (Conceptual)

* An extension is a Laravel for Rust **package** (library crate depending on `laravel-rust` with default features off) with a `ServiceProvider`.
* Through the provider it can add routes, middleware, migrations, commands, scheduled tasks, listeners, `<head>` tags and Vite-built assets (framework features).
* Through the CMS registries it can add blocks (schema + component), collections, field types, data-binding sources and MCP tools.
* It reacts to domain events (`DocumentPublished`, `ReleaseActivated`, `RecordUpdated`, `AgentSessionEnded`…) but cannot intercept or rewrite rendering.
* Install: `cargo add <crate>`, register the provider in `src/app.rs`, `npm run build`, `laravel migrate`.

## 10. Non-Functional Requirements

* **Security:** policies on every action (shared by admin and MCP), hashed API tokens with abilities, rate limiting on auth and MCP, CSRF on web routes, strict upload validation, CSP on the public site, structured rich text (no stored raw HTML). Template blocks: no JS, HTML sanitised against an allowlist, CSS parsed and scoped, external URLs blocked, creation gated by ability.
* **Performance:** static public site served from disk/CDN. Incremental renders via the dependency graph. GIN indexes on `jsonb`. Queue heavy work.
* **Reliability:** durable workflows for publish/takeover/review. Atomic release switching. Locks always recoverable (heartbeats, TTLs, sweeper).
* **Auditability:** every change is a revision attributed to a user or agent. Sessions and releases are logged.
* **Maintainability:** follow `AGENTS.md` conventions. Domain logic in actions, not handlers or MCP adapters.
* **Testability:** HTTP feature tests with fakes. Workflows/jobs tested directly. MCP tools tested against the same actions.
* **Accessibility:** starter blocks and admin meet WCAG 2.2 AA.
* **SEO:** clean URLs, semantic HTML from blocks, meta/OG management, sitemap.

## 11. Potential Future Enhancements

* Comments (as a collection + public form island + moderation queue)
* Simultaneous multi-user editing (Yjs/CRDT) for a single document
* Runtime-installable sandboxed plugins (WASM)
* Forms builder with submissions collection
* Internationalisation (per-locale documents/revisions)
* Semantic search / "related content" via the framework's embedding support
* Headless read API for published content
* Theme/pattern marketplace bundles
* AI-assisted image alt text and SEO suggestions

## 12. Risks and Mitigation

* **Framework is a 0.x beta.** APIs may change.
    * *Mitigation:* pin `laravel-rust`, keep domain logic in plain actions, upgrade deliberately with the bundled upgrade guide, and track gaps (e.g. MCP mounting) early.
* **Realtime without WebSockets.** The framework's Reverb server is documented as local-only, with production pointed at Laravel Cloud, which doesn't suit self-hosting.
    * *Mitigation:* use WordPress-style heartbeat polling (§4.5), so no WebSocket server is needed. The trade-off is toast latency of a few seconds, reduced with adaptive intervals. In-app SSE is available if instant updates are wanted later.
* **Node required in production** for SSR/static rendering.
    * *Mitigation:* package it as a container in the production compose file. Rendering failures fail the release, never the live site.
* **Block/content schema evolution** breaks old revisions.
    * *Mitigation:* `schema_version` on content, per-block migrations, test fixtures of old content.
* **LLM output quality** (inconsistent design, broken structure).
    * *Mitigation:* schema validation, tokens and patterns as the default path, design check with strictness setting, guidelines resource with tier guidance, review mode, one-click rollback, optional screenshot tool for visual self-checking.
* **Primitives make editing harder for non-designers.**
    * *Mitigation:* content mode by default for Authors, pattern parameters that expose simple fields, and design mode only for those with design abilities.
* **Template block abuse** (XSS, CSS that breaks out of its block or the layout).
    * *Mitigation:* no JS, HTML allowlist sanitiser, CSS parsed and scoped under the block selector, external URLs blocked, ability-gated, versioned with rollback.
* **Preview/publish style mismatch.**
    * *Mitigation:* one TypeScript style compiler used by both the admin preview and the publish renderer. Template blocks render server-side for both.
* **Lock UX friction** (stuck locks, unanswered requests).
    * *Mitigation:* heartbeats, timeouts, stale-lock auto-release with working copy preserved, admin stop for agent sessions.
* **Scope creep.**
    * *Mitigation:* hit M1 before LLM work. Keep comments, multisite and CRDT out of scope.

## 13. Open Questions / Decisions Log

**Decided**
* Product name: **Platen CMS** (Platen).
* Stack: Laravel for Rust + Inertia/React/TS/Tailwind + PostgreSQL. Redis for cache and queue. Local → S3 storage.
* Admin lives under `/admin`; the public site owns every other path. No public registration: admins invite users, and `user:create` bootstraps the first admin.
* Comments removed from scope.
* One editor per document, request/accept/deny takeover with keep/discard (§4.5).
* Realtime transport: HTTP heartbeat polling modelled on WordPress's Heartbeat API, with no WebSockets. In-app SSE is an optional later upgrade.
* LLM sessions lock all human-editable content, request takeover from active editors, and notify humans while working.
* LLM publish approval is a setting (`auto` / `require_approval`).
* One site per install, self-hosted only.
* Public site: static generation on publish (Option B).
* Plugins: layered model (declarative → packages → events/webhooks). WASM deferred.
* Composition: primitives → patterns (with parameters) → pages. Big blocks such as hero are patterns, not fixed components (§4.1).
* Design: tokens by default, with creative tiers above (style object with raw values, theme overrides, template blocks, code blocks), governed by a design check with `design_strictness` (§4.2).
* Styles are compiled to CSS at publish time by one TypeScript compiler shared with preview, so runtime designs aren't limited to build-time Tailwind classes.

* Takeover requests expire after 60s unanswered; a lock is stale 2 min after its last heartbeat and passes on with the working copy saved as a version (confirmed 18 Dec 2026).
* Admins can't force-take a human's lock for now; stale locks free themselves.
* Locks and takeover cover collection records as well as pages; the record form autosaves to a working copy.

**To confirm**
1. Can humans request access *from* an active agent session, or only admins stopping it?
2. Agent session scope: always the whole site, or allow a declared narrower scope (e.g. "only the blog")?
3. Block schema source of truth: TypeScript/zod (proposed) vs Rust structs.
4. Default `design_strictness` for new installs: `warn` (proposed) or `strict`?
5. Template block slots (wrapping child blocks): v1 or later (proposed later)?
6. Is headless Chromium an acceptable optional dependency for the LLM `screenshot` tool?
