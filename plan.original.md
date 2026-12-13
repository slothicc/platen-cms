# LaravelPress: A WordPress-like CMS Built on Laravel

## 1. Project Overview

* **Project Name:** LaravelPress (or your chosen name)
* **Goal:** To develop a robust, flexible, and user-friendly Content Management System (CMS) using the Laravel framework, mirroring the core functionalities of WordPress. This will serve as a foundation for rapidly building custom websites.
* **Target Audience:** Developers and agencies seeking a modern, Laravel-based alternative to WordPress for building and managing client websites.
* **Key Differentiators (Potential):** Leverage Laravel's strengths for better performance, security, and developer experience; provide a more opinionated or streamlined approach compared to WordPress (optional, based on design decisions).

## 2. Core Features to Replicate

The following are the essential WordPress features to be included in LaravelPress:

* **Content Management:**
    * Posts (for blog articles, news, etc.)
    * Pages (for static content like About Us, Contact, etc.)
    * Rich Text Editor (WYSIWYG) for content creation.
    * Content Revisions and autosave.
    * Content scheduling and draft modes.
    * Categories and Tags (Taxonomies) for organizing content.
    * Featured Images for posts and pages.
    * Permalink management (SEO-friendly URLs).
* **User Management:**
    * User registration and login.
    * User roles and permissions (Administrator, Editor, Author, Contributor, Subscriber - or similar).
    * User profile management.
* **Media Management:**
    * Media Library for uploading and managing images, videos, documents, etc.
    * Image editing capabilities (crop, resize, rotate).
    * Organizing media (folders, searching).
* **Theme System:**
    * Ability to switch between different themes.
    * Template hierarchy and theme file structure.
    * Theme customization options (logo, colors, menus, widgets - initially basic).
    * Separation of presentation from core logic.
* **Plugin System:**
    * Mechanism for adding extra functionality without modifying core files.
    * Hooks and filters for extending core behavior.
    * Plugin activation and deactivation.
* **Comments System:**
    * Allowing users to comment on posts.
    * Comment moderation (approve, unapprove, mark as spam, trash).
    * Nested comments (optional, but desirable).
* **Settings and Configuration:**
    * General site settings (site title, tagline, timezone).
    * Reading settings (homepage display, posts per page).
    * Discussion settings (comment settings).
    * Media settings (image sizes).
    * Permalink settings.

## 3. Architectural Design and Technology Stack

* **Framework:** Laravel (latest stable version)
* **Database:** MariaDB
* **Frontend:** Blade templates with Livewire
* **Admin Panel:** Build a custom admin interface using Laravel's capabilities. Filament PHP or Nova could be considered to accelerate admin panel development (optional).
* **Templating Engine:** Blade
* **CSS Framework (Optional):** Tailwind CSS or Bootstrap for faster styling.
* **JavaScript:** Vanilla JS or a light library like Alpine.js initially.
* **File Storage:** Local storage initially, with potential for cloud storage integration (S3, etc.).
* **Caching:** Laravel's built-in caching mechanisms using Redis
* **Queueing (Optional):** For background tasks like sending emails, image processing. Using Redis

## 4. Development Plan - Phases and Modules

This plan outlines development in phases. Each phase can be broken down into smaller sprints.

### Phase 1: Foundational Structure and Core

* **Module:** Setup and Core
    * [x] Set up a new Laravel project. (DONE)
    * [x] Configure the database connection. (DONE)
    * [x] Implement basic routing and a home page. (DONE)
    * [x] Design and implement the core database schema (users, posts, pages, taxonomies, comments). (DONE)
    * [x] Set up user authentication (Laravel Breeze). (DONE)
    * [x] Develop the basic admin panel layout and dashboard. (DONE)

* **Module:** Content (Posts and Pages)
    * [x] Create Eloquent model for Post. (DONE)
    * [x] Create Eloquent model for Page. (DONE)
    * [x] Develop controllers and routes for CRUD operations on posts and pages (DONE)
    * [x] Scaffold admin Blade templates for posts and pages (DONE)
    * [x] Integrate Laravel Page builder (PHPageBuilder and Grape JS) for pages (DONE)
    * [ ] Implement basic saving of content as drafts
    * [ ] Display posts and pages on the frontend with basic templates

### Phase 2: Enhancing Content and Media

* **Module:** Taxonomies (Categories and Tags)
    * Create Eloquent models for `Category` and `Tag`.
    * Establish relationships between posts and taxonomies (many-to-many).
    * Develop admin interfaces for managing categories and tags.
    * Implement the ability to assign categories and tags to posts during creation/editing.
    * Display categories and tags on the frontend and create archive pages.
* **Module:** Media Management
    * Develop file upload functionality for the Media Library.
    * Store media information in the database.
    * Implement Browse and selecting media in the admin panel.
    * Integrate media insertion into the rich text editor.
    * Implement basic image handling (displaying different sizes).
* **Module:** Content Enhancements
    * Implement content revisions for posts and pages.
    * Add scheduling functionality for publishing content at a future date.
    * Implement featured images for posts and pages.

### Phase 3: Extensibility and Frontend Presentation

* **Module:** Theme System (Basic)
    * Define a basic theme structure (folders, essential files).
    * Implement the ability to switch themes from the admin panel.
    * Develop a simple default theme.
    * Implement a basic templating system to load views from the active theme.
* **Module:** Plugin System (Basic)
    * Design a basic plugin structure and loading mechanism.
    * Define initial hooks and filters in the core for plugins to interact with.
    * Develop a simple example plugin.
    * Implement plugin activation and deactivation (without complex dependency management initially).
* **Module:** Comments
    * Implement the database schema for comments.
    * Develop the frontend form for submitting comments on posts.
    * Implement comment display on the frontend.
    * Develop the admin interface for moderating comments.

### Phase 4: Refinement and Advanced Features

* **Module:** Settings and Configuration
    * Develop the admin interfaces for managing general settings, reading, discussion, media, and permalinks.
    * Implement the logic to apply these settings across the application.
* **Module:** Theme System (Advanced)
    * Develop more advanced theme customization options (e.g., theme options page).
    * Implement support for menus and widgets (sidebar areas).
* **Module:** Plugin System (Advanced)
    * Refine the plugin API with more hooks and filters.
    * Consider plugin dependency management (optional, more complex).
* **Module:** Search
    * Implement basic search functionality for content.
    * Consider using a dedicated search service (like Algolia or Elasticsearch) for better performance on larger sites (optional).
* **Module:** SEO
    * Implement sitemap generation.
    * Add meta title and description fields to content.
    * Ensure clean and customizable URL structures.

### Phase 5: Polish, Testing, and Deployment

* **Module:** Error Handling and Logging
    * Implement robust error handling and logging.
* **Module:** Security
    * Implement security best practices (CSRF protection, input validation, etc.).
    * Sanitize user input and escape output.
    * Consider rate limiting for login attempts.
* **Module:** Performance Optimization
    * Implement caching strategies (database queries, page caching).
    * Optimize image loading.
    * Minimize frontend assets.
* **Module:** Testing
    * Write automated tests (unit, feature).
    * Perform manual testing across different browsers and devices.
* **Module:** Documentation
    * Document the installation process, core features, theme development, and plugin development.
* **Module:** Deployment
    * Develop a deployment strategy (e.g., using tools like Forge or building custom scripts).

## 5. Database Schema (Conceptual)

```sql
-- Users Table
CREATE TABLE users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'subscriber', -- e.g., admin, editor, author
    remember_token VARCHAR(100),
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
);

-- Posts Table
CREATE TABLE posts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    author_id BIGINT UNSIGNED,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    content LONGTEXT,
    excerpt TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- e.g., draft, pending, publish, private
    type VARCHAR(50) NOT NULL DEFAULT 'post', -- e.g., post, page
    published_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Categories Table
CREATE TABLE categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    parent_id BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- Tags Table
CREATE TABLE tags (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
);

-- Post-Category Pivot Table
CREATE TABLE category_post (
    post_id BIGINT UNSIGNED NOT NULL,
    category_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (post_id, category_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- Post-Tag Pivot Table
CREATE TABLE post_tag (
    post_id BIGINT UNSIGNED NOT NULL,
    tag_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- Comments Table
CREATE TABLE comments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    post_id BIGINT UNSIGNED NOT NULL,
    author_id BIGINT UNSIGNED NULL, -- NULL if not a registered user
    author_name VARCHAR(255) NULL,
    author_email VARCHAR(255) NULL,
    author_url VARCHAR(255) NULL,
    content TEXT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- e.g., pending, approved, spam, trash
    parent_id BIGINT UNSIGNED NULL, -- For nested comments
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
);

-- Media Table
CREATE TABLE media (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    model_type VARCHAR(255), -- e.g., App\Models\Post, App\Models\User
    model_id BIGINT UNSIGNED,
    collection_name VARCHAR(255) NOT NULL, -- e.g., 'featured_image', 'gallery'
    name VARCHAR(255) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(255) NULL,
    disk VARCHAR(255) NOT NULL,
    size BIGINT UNSIGNED NOT NULL,
    manipulations JSON NOT NULL,
    custom_properties JSON NOT NULL,
    responsive_images JSON NOT NULL,
    order_column INT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX media_model_type_model_id_index (model_type, model_id)
);

-- Options Table (for settings)
CREATE TABLE options (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    option_name VARCHAR(191) UNIQUE NOT NULL,
    option_value LONGTEXT NOT NULL,
    autoload VARCHAR(20) NOT NULL DEFAULT 'yes'
);

## 6. Theme Development Guide (Conceptual)

- Themes will reside in a `themes` directory within the main application.
- Each theme will have its own folder.
- Essential theme files will include:
    - `index.blade.php`: The main blog index page.
    - `single.blade.php`: Template for single posts.
    - `page.blade.php`: Template for static pages.
    - `archive.blade.php`: Template for category and tag archives.
    - `404.blade.php`: Error page.
    - `header.blade.php`: Header partial.
    - `footer.blade.php`: Footer partial.
    - `sidebar.blade.php`: Sidebar partial (if applicable).
    - `style.css`: Theme styles.
    - `theme.json` (or similar config file): Theme metadata (name, version, author, supported features).
- Themes will have access to data through variables passed from controllers.
- Implement an asset loading mechanism for theme CSS and JavaScript.

## 7. Plugin Development Guide (Conceptual)

- Plugins will reside in a `plugins` directory.
- Each plugin will have its own folder.
- A main plugin file (e.g., `plugin.php` or a dedicated class) will be the entry point.
- Plugins will interact with the core using a system of actions and filters.
    - **Actions:** Allow plugins to execute code at specific points in the request lifecycle (e.g., `after_save_post`, `on_user_register`).
    - **Filters:** Allow plugins to modify data before it is used or displayed (e.g., `the_content`, `the_title`).
- Define clear documentation for available actions and filters.
- Implement a mechanism for plugins to define their own routes, controllers, and views (optional, for more complex plugins).
- Consider a simple plugin header comment for metadata (name, description, version, author).

## 8. Non-Functional Requirements

- **Security:** Implement robust security measures against common web vulnerabilities (XSS, SQL injection, CSRF). Regular security audits are recommended.
- **Performance:** Optimize database queries, implement caching, and minimize frontend asset loading to ensure fast page load times.
- **Scalability:** Design the application with scalability in mind, considering database indexing, caching, and potentially load balancing for high-traffic websites.
- **Maintainability:** Write clean, well-commented code following Laravel conventions.
- **Testability:** Write automated tests to ensure code quality and prevent regressions.
- **User Experience (Admin Panel):** Design an intuitive and easy-to-use administrative interface for content creators and administrators.
- **SEO Friendliness:** Ensure clean URLs, proper HTML structure, and tools for managing meta tags.

## 9. Potential Future Enhancements

- **Multisite Capability:** Allow managing multiple websites from a single LaravelPress installation.
- **REST API:** Develop a comprehensive REST API for headless CMS capabilities.
- **Block Editor (Gutenberg like):** Implement a modern block-based content editor for a more visual editing experience.
- **E-commerce Integration:** Develop a core e-commerce functionality or a robust integration point for e-commerce plugins.
- **Internationalization (i18n) and Localization (l10n):** Make the CMS translatable.
- **CLI Commands:** Develop Artisan commands for common tasks (e.g., installing themes/plugins, managing users).
- **Background Jobs:** Utilize Laravel's queueing system for tasks like sending emails, image optimization, etc.
- **Version Control Integration (for Themes/Plugins):** Explore ways to integrate with Git for managing theme and plugin development.

## 10. Development Workflow and Collaboration

- **Version Control:** Use Git (GitHub, GitLab, or Bitbucket).
- **Branching Strategy:** Adopt a branching strategy (e.g., Gitflow).
- **Task Management:** Use a project management tool (e.g., Jira, Trello, Asana).
- **Communication:** Establish clear communication channels (e.g., Slack, Microsoft Teams).
- **Code Reviews:** Implement code review processes.

## 11. Risks and Mitigation

- **Underestimating Complexity:** Replicating a system as extensive as WordPress is a significant undertaking.
    - **Mitigation:** Start with core features and iterate. Clearly define the scope of each phase.
- **Performance Issues with Scale:** As the number of users and content grows, performance can degrade.
    - **Mitigation:** Prioritize performance optimization throughout development. Implement caching early.
- **Security Vulnerabilities:** Building a CMS requires careful attention to security.
    - **Mitigation:** Follow security best practices, use Laravel's built-in features, and consider security audits.
- **Maintaining Extensibility (Themes and Plugins):** Designing a flexible and stable API for themes and plugins is challenging.
    - **Mitigation:** Plan the hooks and filters carefully. Document the API thoroughly.

## 12. Success Metrics

- Successful implementation of core features.
- Stable and performant application.
- Positive feedback from developers and users who build websites with it.
- Growing number of themes and plugins developed for the platform (in the long term).

This plan provides a comprehensive roadmap for developing a WordPress-like CMS using Laravel. Remember to continuously evaluate and adjust the plan based on progress and feedback. Good luck!