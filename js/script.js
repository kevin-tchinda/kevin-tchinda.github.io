// ============================================
// Global State
// ============================================
const VALID_VIEWS = ['whoami', 'projects', 'tech', 'about'];
const RESUME_PATH = 'assets/docs/Kevin_Tchinda_Resume.pdf';
const CONTACT_EMAIL = 'kevin.tchinda@kevs.qinsera.ca';

// Option B Hybrid AI config:
// Leave empty to run purely in instant client-side dynamic mode.
// Later, set to your Render FastAPI endpoint (expects POST { question, lang, history } -> { reply, links? }).
// If the backend times out or fails, the assistant falls back instantly to the local dynamic engine.
const ASSISTANT_API_URL = '';
const ASSISTANT_TIMEOUT_MS = 4000;
const HEALTH_CACHE_TTL_MS = 60000;
const HEALTH_TIMEOUT_MS = 3500;
const SHELL_COMMANDS = ['help', 'whoami', 'ls', 'projects', 'cat', 'open', 'tech', 'about', 'resume', 'playables', 'ask', 'lang', 'contact', 'clear', 'exit'];

let currentView = 'whoami';
let projectsData = [];
let techCategories = {};
let playablesData = [];
let profileData = {};
let i18n = null;
let currentLanguage = 'en';
let currentFilter = 'all';
const PLAYABLES_INITIAL_CAP = 6;
let currentPlayableFilter = 'all';
let playablesSearchQuery = '';
let playablesExpanded = false;
let showInDevelopment = false;
let expandedProjectIds = new Set();
let renderHealthCache = new Map();
let shellOpen = false;
let shellHistory = [];
let shellHistoryIndex = -1;
let shellActiveTab = 'projects';
let shellInitialized = false;
let shellLastProject = null;
let footerVisible = false;
let commandFeedback = '';
let commandBarOpen = false;
let dataLoaded = false;
let assistantHistory = [];

// ============================================
// Helpers
// ============================================
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getTranslations() {
    return i18n?.[currentLanguage] || i18n?.en || {};
}

function localizedField(item, field) {
    if (currentLanguage === 'fr' && item?.[`${field}_fr`] !== undefined) {
        return item[`${field}_fr`];
    }
    return item?.[field] || '';
}

function isTouchDevice() {
    return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
}

function isSafeUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return url.startsWith('/') || url.startsWith('https://') || url.startsWith('http://') || url.startsWith('#');
}

function getViewFromHash() {
    const hash = window.location.hash.replace(/^#/, '').toLowerCase();
    if (VALID_VIEWS.includes(hash)) return hash;
    return 'whoami';
}

function isShellHash() {
    return window.location.hash.replace(/^#/, '').toLowerCase() === 'shell';
}

function navigateTo(view, { updateHash = true } = {}) {
    if (!VALID_VIEWS.includes(view)) return;
    currentView = view;
    currentFilter = 'all';
    commandFeedback = '';
    commandBarOpen = false;

    if (updateHash) {
        const targetHash = view === 'whoami' ? '#whoami' : `#${view}`;
        if (window.location.hash !== targetHash) {
            history.pushState(null, '', targetHash);
        }
    }

    renderCurrentView();
}

// ============================================
// Language Detection & Switching
// ============================================
function detectLanguage() {
    const saved = localStorage.getItem('lang');
    if (saved === 'en' || saved === 'fr') return saved;
    const browserLang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
    return browserLang.startsWith('fr') ? 'fr' : 'en';
}

function setLanguage(lang) {
    if (lang !== 'en' && lang !== 'fr') return;
    currentLanguage = lang;
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    updateLanguageUI();
    renderCurrentView();
    renderPlayables();
}

function updateLanguageUI() {
    const t = getTranslations();
    const langToggle = document.getElementById('langToggle');
    if (langToggle) {
        langToggle.textContent = currentLanguage === 'en' ? 'FR' : 'EN';
        langToggle.setAttribute(
            'aria-label',
            currentLanguage === 'en' ? 'Passer en français' : 'Switch to English'
        );
    }

    const footerGithub = document.getElementById('footerGithub');
    const footerLinkedin = document.getElementById('footerLinkedin');
    const footerEmail = document.getElementById('footerEmail');
    if (footerGithub) footerGithub.textContent = t?.footer?.github || 'GitHub';
    if (footerLinkedin) footerLinkedin.textContent = t?.footer?.linkedin || 'LinkedIn';
    if (footerEmail) footerEmail.textContent = t?.footer?.email || 'Email';

    updateFooterUI();
    updateAssistantChrome();
    updateShellUI();
}

function updateAssistantChrome() {
    const t = getTranslations();
    const titleEl = document.getElementById('aiPanelTitle');
    const inputEl = document.getElementById('aiInput');
    const sendEl = document.getElementById('aiSend');
    const closeEl = document.getElementById('aiClose');
    const resetEl = document.getElementById('aiReset');
    const toggleEl = document.getElementById('aiToggle');
    const panelEl = document.getElementById('aiPanel');
    const suggestionsEl = document.getElementById('aiSuggestions');
    const messagesEl = document.getElementById('aiMessages');

    if (titleEl) titleEl.textContent = t?.assistant?.title || 'AI Assistant';
    if (inputEl) inputEl.placeholder = t?.assistant?.placeholder || 'Ask about projects, skills, resume...';
    if (sendEl) sendEl.textContent = t?.assistant?.send || 'Send';
    if (closeEl) closeEl.setAttribute('aria-label', t?.assistant?.close_label || 'Close AI Assistant');
    if (resetEl) {
        const resetLabel = t?.assistant?.reset_label || 'Reset chat';
        resetEl.setAttribute('aria-label', resetLabel);
        resetEl.setAttribute('title', resetLabel);
    }
    if (toggleEl) toggleEl.setAttribute('aria-label', t?.assistant?.open_label || 'Open AI Assistant');
    if (panelEl) panelEl.setAttribute('aria-label', t?.assistant?.title || 'AI Assistant');

    // Update initial greeting only if no conversation has started yet
    if (messagesEl && assistantHistory.length === 0 && messagesEl.children.length <= 1) {
        messagesEl.innerHTML = '';
        appendAssistantMessage(t?.assistant?.greeting || 'How can I help you today?', []);
    }

    if (suggestionsEl && Array.isArray(t?.assistant?.suggestions)) {
        suggestionsEl.innerHTML = t.assistant.suggestions
            .map(q => `<button class="suggestion-chip" type="button" data-question="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
            .join('');
        suggestionsEl.querySelectorAll('.suggestion-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const question = chip.dataset.question;
                if (question && inputEl) {
                    inputEl.value = question;
                    sendMessage();
                }
            });
        });
    }
}

// ============================================
// Fetch Data
// ============================================
async function fetchData() {
    try {
        const [projectsRes, techRes, playablesRes, profileRes, i18nRes] = await Promise.all([
            fetch('assets/json/projects.json'),
            fetch('assets/json/tech.json'),
            fetch('assets/json/playables.json'),
            fetch('assets/json/profile.json'),
            fetch('assets/json/i18n.json')
        ]);

        if (!projectsRes.ok || !techRes.ok || !playablesRes.ok || !profileRes.ok || !i18nRes.ok) {
            throw new Error('Failed to fetch one or more portfolio data files.');
        }

        const [projects, tech, playables, profile, translations] = await Promise.all([
            projectsRes.json(),
            techRes.json(),
            playablesRes.json(),
            profileRes.json(),
            i18nRes.json()
        ]);

        projectsData = Array.isArray(projects) ? projects : [];
        techCategories = tech && typeof tech === 'object' ? tech : {};
        playablesData = Array.isArray(playables) ? playables : [];
        profileData = profile && typeof profile === 'object' ? profile : {};
        i18n = translations;
        dataLoaded = true;

        currentLanguage = detectLanguage();
        document.documentElement.lang = currentLanguage;
        currentView = getViewFromHash();

        updateLanguageUI();
        renderCurrentView();
        renderPlayables();

        if (isShellHash()) {
            openShellWorkspace({ updateHash: false });
        }
    } catch (error) {
        console.error('Portfolio load error:', error);
        renderErrorState();
    }
}

function renderErrorState() {
    const container = document.getElementById('viewContainer');
    const countSpan = document.getElementById('playablesCount');
    const t = getTranslations();

    if (container) {
        container.innerHTML = `
            <div class="command-header">
                <span class="command-text">&gt;_ error</span>
            </div>
            <div class="error-state">
                <p>${escapeHtml(t?.errors?.load_failed || 'Failed to load portfolio data. Please try again.')}</p>
                <button type="button" class="nav-btn back-btn" id="retryLoadBtn">${escapeHtml(t?.errors?.retry || 'Retry')}</button>
            </div>
        `;
        document.getElementById('retryLoadBtn')?.addEventListener('click', fetchData);
    }

    if (countSpan) {
        countSpan.textContent = `>_ ${t?.errors?.load_failed || 'Unable to load playables'}`;
    }
}

// ============================================
// Command Header (Click or press / for CLI)
// ============================================
function renderCommandHeaderHtml(commandText) {
    const t = getTranslations();
    if (commandBarOpen) {
        return `
            <div class="command-header">
                <form class="command-form" id="commandForm" autocomplete="off">
                    <span class="command-text">&gt;_</span>
                    <input
                        type="text"
                        id="commandInput"
                        class="command-input"
                        placeholder="${escapeHtml(t?.commands?.placeholder || 'type a command... (help)')}"
                        aria-label="Terminal command input"
                    >
                </form>
            </div>
            ${commandFeedback ? `<div class="command-output">&gt;_ ${escapeHtml(commandFeedback)}</div>` : ''}
        `;
    }

    return `
        <div class="command-header">
            <span class="command-text interactive" id="commandTrigger" role="button" tabindex="0" title="${escapeHtml(t?.commands?.hint || 'Click or press / to type a command')}">&gt;_ ${escapeHtml(commandText)}</span>
            <span class="command-hint">[ / ]</span>
        </div>
        ${commandFeedback ? `<div class="command-output">&gt;_ ${escapeHtml(commandFeedback)}</div>` : ''}
    `;
}

function bindCommandHeader() {
    const trigger = document.getElementById('commandTrigger');
    if (trigger) {
        const openBar = () => {
            commandBarOpen = true;
            renderCurrentView();
        };
        trigger.addEventListener('click', openBar);
        trigger.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openBar();
            }
        });
    }

    const form = document.getElementById('commandForm');
    const input = document.getElementById('commandInput');
    if (form && input) {
        input.focus();
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                commandBarOpen = false;
                renderCurrentView();
            }
        });
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            runTerminalCommand(input.value);
        });
    }
}

function runTerminalCommand(raw) {
    const t = getTranslations();
    const cleaned = raw.trim().toLowerCase();
    commandBarOpen = false;

    if (!cleaned) {
        commandFeedback = '';
        renderCurrentView();
        return;
    }

    if (cleaned === 'whoami' || cleaned === 'home') {
        navigateTo('whoami');
        return;
    }
    if (cleaned === 'projects' || cleaned === 'ls') {
        navigateTo('projects');
        return;
    }
    if (cleaned === 'tech' || cleaned === 'stack') {
        navigateTo('tech');
        return;
    }
    if (cleaned === 'about') {
        navigateTo('about');
        return;
    }
    if (cleaned === 'playables') {
        document.getElementById('playables')?.scrollIntoView({ behavior: 'smooth' });
        commandFeedback = '';
        renderCurrentView();
        return;
    }
    if (cleaned === 'lang en' || cleaned === 'en') {
        setLanguage('en');
        commandFeedback = 'Language set to English.';
        renderCurrentView();
        return;
    }
    if (cleaned === 'lang fr' || cleaned === 'fr') {
        setLanguage('fr');
        commandFeedback = 'Langue définie sur Français.';
        renderCurrentView();
        return;
    }
    if (cleaned === 'contact' || cleaned === 'footer') {
        setFooterVisible(!footerVisible);
        commandFeedback = '';
        renderCurrentView();
        return;
    }
    if (cleaned === 'resume' || cleaned === 'cv') {
        window.open(RESUME_PATH, '_blank', 'noopener,noreferrer');
        commandFeedback = '';
        renderCurrentView();
        return;
    }
    if (cleaned === 'clear') {
        commandFeedback = '';
        renderCurrentView();
        return;
    }
    if (cleaned === 'shell') {
        openShellWorkspace();
        commandFeedback = '';
        renderCurrentView();
        return;
    }
    if (cleaned === 'help') {
        commandFeedback = t?.commands?.help || 'Commands: whoami · projects · tech · about · playables · shell · lang en|fr · contact · resume · footer · clear';
        renderCurrentView();
        return;
    }
    if (cleaned.startsWith('open ')) {
        const query = cleaned.slice(5).trim();
        const projectMatch = projectsData.find(p => p.demo && p.name.toLowerCase().includes(query));
        if (projectMatch && isSafeUrl(projectMatch.demo)) {
            window.open(projectMatch.demo, '_blank', 'noopener,noreferrer');
            commandFeedback = `Opening ${projectMatch.name}...`;
            renderCurrentView();
            return;
        }
        const playableMatch = playablesData.find(p => p.enabled && p.title.toLowerCase().includes(query));
        if (playableMatch && isSafeUrl(playableMatch.path)) {
            window.location.href = playableMatch.path;
            return;
        }
    }

    commandFeedback = t?.commands?.unknown || 'Unknown command. Type help for available commands.';
    renderCurrentView();
}

// ============================================
// Render Functions
// ============================================
function bindCopyEmailButton(buttonId) {
    const copyBtn = document.getElementById(buttonId);
    if (!copyBtn) return;

    const t = getTranslations();
    const copyLabel = copyBtn.dataset.defaultLabel || t?.about?.copy_email || 'Copy email';
    const copiedLabel = t?.about?.copied || 'copied!';

    copyBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(CONTACT_EMAIL);
        } catch {
            const temp = document.createElement('textarea');
            temp.value = CONTACT_EMAIL;
            temp.style.position = 'fixed';
            temp.style.opacity = '0';
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            temp.remove();
        }
        copyBtn.classList.add('copied');
        const labelSpan = copyBtn.querySelector('span');
        if (labelSpan) labelSpan.textContent = copiedLabel;
        setTimeout(() => {
            copyBtn.classList.remove('copied');
            if (labelSpan) labelSpan.textContent = copyLabel;
        }, 1800);
    });
}

function renderCurrentView() {
    if (!dataLoaded) return;
    const container = document.getElementById('viewContainer');
    if (!container) return;

    const t = getTranslations();

    if (currentView === 'whoami') {
        const quickResume = t?.whoami?.quick_resume || 'Resume';
        const quickEmail = t?.whoami?.quick_email || 'Copy email';
        container.innerHTML = `
            ${renderCommandHeaderHtml(t?.whoami?.command || 'whoami')}
            <div class="whoami-name">${escapeHtml(t?.whoami?.name || 'Kevin Tchinda')}</div>
            <div class="whoami-title">${escapeHtml(t?.whoami?.title || 'AI Engineer')}</div>
            <div class="whoami-tagline">&gt;_ ${escapeHtml(t?.whoami?.tagline || 'Fine-tuning LLMs and building ML-driven solutions; plus the software and pipelines to test and ship them.')}</div>
            <div class="whoami-meta-row">
                <span>${escapeHtml(t?.whoami?.meta || 'Ottawa, Canada; Bilingual (EN/FR)')}</span>
                <div class="whoami-actions">
                    <a href="${RESUME_PATH}" target="_blank" rel="noopener noreferrer" class="quick-action">
                        <ion-icon name="document-text-outline" aria-hidden="true"></ion-icon>
                        <span>${escapeHtml(quickResume)}</span>
                    </a>
                    <button type="button" class="quick-action" id="whoamiCopyEmail" data-default-label="${escapeHtml(quickEmail)}">
                        <ion-icon name="copy-outline" aria-hidden="true"></ion-icon>
                        <span>${escapeHtml(quickEmail)}</span>
                    </button>
                </div>
            </div>
        `;
        bindCopyEmailButton('whoamiCopyEmail');
        updateNavButtons(false);
    } else if (currentView === 'projects') {
        renderProjectsView(container, t);
        updateNavButtons(true);
    } else if (currentView === 'tech') {
        renderTechView(container, t);
        updateNavButtons(true);
    } else if (currentView === 'about') {
        renderAboutView(container, t);
        updateNavButtons(true);
    }

    bindCommandHeader();
}

// ============================================
// Reusable SVG Architecture Pipeline & Live Render Health Dot
// ============================================
function renderPipelineSvg(stages, label) {
    if (!Array.isArray(stages) || stages.length === 0) return '';

    const nodeW = 118;
    const nodeH = 38;
    const gap = 22;
    const padX = 6;
    const padY = 6;
    const totalW = padX * 2 + stages.length * nodeW + Math.max(0, stages.length - 1) * gap;
    const totalH = padY * 2 + nodeH;
    const midY = padY + nodeH / 2;

    const parts = [];
    stages.forEach((stage, i) => {
        const x = padX + i * (nodeW + gap);
        const isFirst = i === 0;
        const isLast = i === stages.length - 1;
        const stroke = isFirst ? '#C45C3A' : (isLast ? '#E6B85C' : '#4A423C');
        const textFill = (isFirst || isLast) ? '#F5F0E8' : '#C8C0B5';
        const raw = String(stage ?? '');
        const clipped = raw.length > 18 ? raw.slice(0, 17) + '…' : raw;

        parts.push(
            `<rect x="${x}" y="${padY}" width="${nodeW}" height="${nodeH}" rx="6" fill="#2C2824" stroke="${stroke}" stroke-width="1.2"/>` +
            `<text x="${x + nodeW / 2}" y="${midY + 3.5}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9.5" fill="${textFill}">${escapeHtml(clipped)}</text>`
        );

        if (i < stages.length - 1) {
            const x1 = x + nodeW + 2;
            const x2 = x + nodeW + gap - 4;
            parts.push(
                `<line x1="${x1}" y1="${midY}" x2="${x2}" y2="${midY}" stroke="#A0968A" stroke-width="1.2"/>` +
                `<polygon points="${x2},${midY - 3} ${x2 + 5},${midY} ${x2},${midY + 3}" fill="#C45C3A"/>`
            );
        }
    });

    const safeLabel = escapeHtml(label || 'Architecture pipeline');
    return `
        <div class="project-pipeline">
            <div class="pipeline-label">&gt;_ ${safeLabel}</div>
            <div class="pipeline-svg-wrap">
                <svg class="pipeline-svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="${safeLabel}">
                    ${parts.join('')}
                </svg>
            </div>
        </div>
    `;
}

function renderProjectPipelinesHtml(project) {
    const defaultLabel = getTranslations()?.projects?.pipeline_label || 'Pipeline';
    const primary = Array.isArray(project.pipeline) && project.pipeline.length
        ? renderPipelineSvg(project.pipeline, project.pipeline_label || defaultLabel)
        : '';
    const secondary = Array.isArray(project.alt_pipeline) && project.alt_pipeline.length
        ? renderPipelineSvg(project.alt_pipeline, project.alt_pipeline_label || defaultLabel)
        : '';
    return primary + secondary;
}

function getHealthLabel(status) {
    const h = getTranslations()?.projects?.health || {};
    if (status === 'awake') return h.awake || 'Render awake; fast start';
    if (status === 'sleeping') return h.sleeping || 'Render sleeping; allow ~60s to wake';
    if (status === 'checking') return h.checking || 'Checking Render status...';
    return h.unknown || 'Hosted on Render free tier; allow ~60s to wake after inactivity.';
}

async function checkRenderHealth(url) {
    if (!url || !isSafeUrl(url)) return 'unknown';

    const cached = renderHealthCache.get(url);
    if (cached && Date.now() - cached.ts < HEALTH_CACHE_TTL_MS) {
        return cached.status;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
        await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
        clearTimeout(timer);
        renderHealthCache.set(url, { status: 'awake', ts: Date.now() });
        return 'awake';
    } catch (err) {
        clearTimeout(timer);
        const status = err?.name === 'AbortError' ? 'sleeping' : 'unknown';
        renderHealthCache.set(url, { status, ts: Date.now() });
        return status;
    }
}

function refreshRenderHealthDots(root = document) {
    const nodes = root.querySelectorAll('[data-wakeup-url]');
    nodes.forEach(node => {
        const url = node.getAttribute('data-wakeup-url');
        if (!url) return;

        const applyStatus = (status) => {
            const dot = node.querySelector('.health-dot');
            const label = node.querySelector('.health-label');
            if (dot) {
                dot.className = `health-dot ${status}`;
            }
            if (label) {
                label.textContent = getHealthLabel(status);
            }
        };

        const cached = renderHealthCache.get(url);
        if (cached && Date.now() - cached.ts < HEALTH_CACHE_TTL_MS) {
            applyStatus(cached.status);
            return;
        }

        applyStatus('checking');
        checkRenderHealth(url).then(applyStatus);
    });
}

function renderProjectsView(container, t) {
    const devProjects = projectsData.filter(p => p.status === 'in_development');
    const matchesFilter = (project) => {
        if (currentFilter === 'demo') return Boolean(project.demo);
        if (currentFilter === 'github') return Boolean(project.github);
        return true;
    };

    const primaryProjects = projectsData.filter(p => p.status !== 'in_development' && matchesFilter(p));
    const visibleDevProjects = showInDevelopment ? devProjects.filter(matchesFilter) : [];
    const filteredProjects = [...primaryProjects, ...visibleDevProjects];

    const filters = t?.projects?.filters || {};
    const statusLabels = t?.projects?.status || {};
    const linkLabels = t?.projects?.links || {};
    const detailsShowLabel = t?.projects?.details_show || 'details';
    const detailsHideLabel = t?.projects?.details_hide || 'hide details';
    const wakeupNote = t?.projects?.wakeup_note || 'Hosted on Render free tier; allow ~60s to wake after inactivity.';

    let projectsHtml = `
        ${renderCommandHeaderHtml(t?.projects?.command || 'projects --list')}
        <div class="filter-bar">
            <button type="button" class="filter-chip ${currentFilter === 'all' ? 'active' : ''}" data-filter="all">${escapeHtml(filters.all || 'All')}</button>
            <button type="button" class="filter-chip ${currentFilter === 'demo' ? 'active' : ''}" data-filter="demo">${escapeHtml(filters.demo || 'Demo')}</button>
            <button type="button" class="filter-chip ${currentFilter === 'github' ? 'active' : ''}" data-filter="github">${escapeHtml(filters.github || 'GitHub')}</button>
        </div>
        <ul class="project-list">
    `;

    filteredProjects.forEach(project => {
        const description = localizedField(project, 'description');
        const note = localizedField(project, 'note');
        const detailsList = currentLanguage === 'fr' && Array.isArray(project.details_fr)
            ? project.details_fr
            : (Array.isArray(project.details) ? project.details : []);
        const isExpanded = expandedProjectIds.has(project.id);
        const statusKey = project.status || '';
        const statusLabel = statusKey ? (statusLabels[statusKey] || statusKey.replace(/_/g, ' ')) : '';
        const techList = Array.isArray(project.tech) ? project.tech : [];
        const hasGithub = isSafeUrl(project.github);
        const hasDemo = isSafeUrl(project.demo);
        const detailsPanelId = `project-details-${project.id}`;

        projectsHtml += `
            <li class="project-item">
                <div class="project-main">
                    <div class="project-header-row">
                        <div class="project-name">
                            <ion-icon name="document-text-outline" aria-hidden="true"></ion-icon>
                            ${escapeHtml(project.name)}
                        </div>
                        ${statusLabel ? `<span class="project-status ${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>` : ''}
                    </div>
                    ${description ? `<p class="project-description">${escapeHtml(description)}</p>` : ''}
                    ${note ? `<p class="project-note">${escapeHtml(note)}</p>` : ''}
                    ${techList.length ? `<div class="project-tech">${techList.map(tech => `<span class="tech-badge">${escapeHtml(tech)}</span>`).join('')}</div>` : ''}
                    ${project.render_wakeup ? `<div class="project-wakeup" data-wakeup-url="${escapeHtml(project.wakeup_url || '')}"><span class="health-dot checking" aria-hidden="true"></span><span class="health-label">${escapeHtml(getHealthLabel('unknown'))}</span></div>` : ''}
                    ${(detailsList.length || (project.pipeline && project.pipeline.length)) ? `
                        <button type="button" class="details-toggle" data-project-id="${escapeHtml(project.id)}" aria-expanded="${String(isExpanded)}" aria-controls="${escapeHtml(detailsPanelId)}">
                            &gt;_ ${escapeHtml(isExpanded ? detailsHideLabel : detailsShowLabel)}
                        </button>
                        <div class="project-details" id="${escapeHtml(detailsPanelId)}"${isExpanded ? '' : ' hidden'}>
                            ${renderProjectPipelinesHtml(project)}
                            ${detailsList.length ? `
                                <ul class="project-details-list">
                                    ${detailsList.map(step => `<li>${escapeHtml(step)}</li>`).join('')}
                                </ul>
                            ` : ''}
                        </div>
                    ` : ''}
                </div>
                <div class="project-links">
                    ${hasGithub ? `<a href="${escapeHtml(project.github)}" target="_blank" rel="noopener noreferrer" class="project-link"><ion-icon name="logo-github" aria-hidden="true"></ion-icon> ${escapeHtml(linkLabels.github || 'GitHub')}</a>` : `<span class="project-link disabled" aria-disabled="true"><ion-icon name="logo-github" aria-hidden="true"></ion-icon> ${escapeHtml(linkLabels.github || 'GitHub')}</span>`}
                    ${hasDemo ? `<a href="${escapeHtml(project.demo)}" target="_blank" rel="noopener noreferrer" class="project-link"><ion-icon name="play-outline" aria-hidden="true"></ion-icon> ${escapeHtml(linkLabels.demo || 'Demo')}</a>` : `<span class="project-link disabled" aria-disabled="true"><ion-icon name="play-outline" aria-hidden="true"></ion-icon> ${escapeHtml(linkLabels.demo || 'Demo')}</span>`}
                </div>
            </li>
        `;
    });

    projectsHtml += `</ul>`;

    if (currentFilter === 'all' && devProjects.length > 0) {
        const toggleTemplate = showInDevelopment
            ? (t?.projects?.hide_dev || 'hide in development ({{count}})')
            : (t?.projects?.show_dev || 'show in development ({{count}})');
        projectsHtml += `
            <div class="dev-toggle-row">
                <button type="button" class="dev-toggle-btn" id="toggleDevProjectsBtn" aria-expanded="${String(showInDevelopment)}">
                    &gt;_ ${escapeHtml(toggleTemplate.replace('{{count}}', devProjects.length))}
                </button>
            </div>
        `;
    }

    const countTemplate = t?.projects?.items_count || '{{count}} items';
    projectsHtml += `<div class="items-count">&gt;_ ${escapeHtml(countTemplate.replace('{{count}}', filteredProjects.length))}</div>`;

    container.innerHTML = projectsHtml;

    container.querySelectorAll('.filter-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            currentFilter = chip.dataset.filter;
            renderCurrentView();
        });
    });

    container.querySelectorAll('.details-toggle').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = parseInt(btn.dataset.projectId, 10);
            if (expandedProjectIds.has(id)) {
                expandedProjectIds.delete(id);
            } else {
                expandedProjectIds.add(id);
            }
            renderCurrentView();
        });
    });

    document.getElementById('toggleDevProjectsBtn')?.addEventListener('click', () => {
        showInDevelopment = !showInDevelopment;
        renderCurrentView();
    });

    refreshRenderHealthDots(container);
}

function renderTechView(container, t) {
    let techHtml = renderCommandHeaderHtml(t?.tech?.command || 'tech --stack');

    Object.entries(techCategories).forEach(([key, items]) => {
        const categoryName = t?.tech?.categories?.[key] || key.replace(/_/g, ' & ').toUpperCase();
        const safeItems = Array.isArray(items) ? items : [];
        techHtml += `
            <div class="tech-category">
                <h3>${escapeHtml(categoryName)}</h3>
                <div class="tech-badges">
                    ${safeItems.map(item => `<span class="tech-badge">${escapeHtml(item)}</span>`).join('')}
                </div>
            </div>
        `;
    });

    const totalItems = Object.values(techCategories).flat().length;
    const countTemplate = t?.tech?.items_count || '{{count}} items';
    techHtml += `<div class="items-count">&gt;_ ${escapeHtml(countTemplate.replace('{{count}}', totalItems))}</div>`;

    container.innerHTML = techHtml;
}

function renderAboutView(container, t) {
    const contactLabel = t?.about?.contact_label || 'Contact:';
    const copyLabel = t?.about?.copy_email || 'Copy email';

    container.innerHTML = `
        ${renderCommandHeaderHtml(t?.about?.command || 'about --me')}
        <div class="about-name">${escapeHtml(t?.whoami?.name || 'Kevin Tchinda')}</div>
        <div class="about-title">${escapeHtml(t?.whoami?.title || 'AI Engineer')}</div>
        <div class="about-bio">${escapeHtml(t?.about?.bio || 'AI Engineer with a software engineering background. I fine-tune LLMs with problem-specific context, build ML models that surface insights and predict outcomes, and engineer the software and pipelines around them for fast beta testing.')}</div>
        <div class="about-details">
            <div>${escapeHtml(t?.about?.location || 'Based in Ottawa, Canada; authorized to work in Canada without sponsorship (PGWP).')}</div>
            <div>${escapeHtml(t?.about?.interests || 'Interests: reading, swimming, anime, series.')}</div>
            <div class="about-contact-row">
                <span>${escapeHtml(contactLabel)} ${escapeHtml(CONTACT_EMAIL)}</span>
                <button type="button" class="copy-email-btn" id="copyEmailBtn" data-default-label="${escapeHtml(copyLabel)}" aria-label="${escapeHtml(copyLabel)}">
                    <ion-icon name="copy-outline" aria-hidden="true"></ion-icon>
                    <span>${escapeHtml(copyLabel)}</span>
                </button>
            </div>
        </div>
        <a href="${RESUME_PATH}" class="resume-button" target="_blank" rel="noopener noreferrer">
            <ion-icon name="document-text-outline" aria-hidden="true"></ion-icon>
            ${escapeHtml(t?.about?.resume_button || 'Download Resume')}
        </a>
    `;

    bindCopyEmailButton('copyEmailBtn');
}

function updateNavButtons(showBack) {
    const navContainer = document.getElementById('navButtons');
    if (!navContainer) return;

    const t = getTranslations();
    const navItems = [
        { view: 'projects', label: t?.navigation?.projects || 'Projects' },
        { view: 'tech', label: t?.navigation?.tech || 'Tech Stack' },
        { view: 'about', label: t?.navigation?.about || 'About' }
    ];

    const backHtml = showBack
        ? `<button type="button" class="nav-btn back-btn" data-view="back">${escapeHtml(t?.navigation?.back || 'Back')}</button>`
        : '';

    const itemsHtml = navItems.map(item => {
        const isActive = currentView === item.view;
        return `<button type="button" class="nav-btn${isActive ? ' active' : ''}" data-view="${item.view}"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</button>`;
    }).join('');

    navContainer.innerHTML = backHtml + itemsHtml;

    navContainer.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            navigateTo(view === 'back' ? 'whoami' : view);
        });
    });
}

// ============================================
// Render Playables
// ============================================
function renderPlayables() {
    const grid = document.getElementById('playablesGrid');
    const countSpan = document.getElementById('playablesCount');
    const commandSpan = document.getElementById('playablesCommand');
    const filtersEl = document.getElementById('playablesFilters');
    const searchEl = document.getElementById('playablesSearch');
    const moreWrap = document.getElementById('playablesMoreWrap');
    const moreBtn = document.getElementById('playablesMoreBtn');

    if (!grid) return;

    const t = getTranslations();
    const enabledPlayables = [...playablesData].reverse().filter(p => p.enabled !== false);
    const activeTypes = [...new Set(enabledPlayables.map(p => p.type))];

    if (commandSpan) {
        commandSpan.textContent = `>_ ${t?.playables?.command || 'playables --list'}`;
    }

    if (searchEl) {
        searchEl.placeholder = t?.playables?.search_placeholder || 'filter playables...';
    }

    // Category filter chips with live item counts
    if (filtersEl) {
        if (activeTypes.length >= 2) {
            filtersEl.hidden = false;
            const filterLabels = t?.playables?.filters || {};
            const allTypes = ['all', ...activeTypes];
            filtersEl.innerHTML = allTypes.map(type => {
                const count = type === 'all'
                    ? enabledPlayables.length
                    : enabledPlayables.filter(p => p.type === type).length;
                const label = filterLabels[type] || type.toUpperCase();
                return `
                    <button type="button" class="filter-chip ${currentPlayableFilter === type ? 'active' : ''}" data-playable-filter="${escapeHtml(type)}">
                        ${escapeHtml(label)} (${count})
                    </button>
                `;
            }).join('');
            filtersEl.querySelectorAll('.filter-chip').forEach(chip => {
                chip.addEventListener('click', () => {
                    currentPlayableFilter = chip.dataset.playableFilter;
                    renderPlayables();
                });
            });
        } else {
            filtersEl.hidden = true;
            currentPlayableFilter = 'all';
        }
    }

    const q = playablesSearchQuery.trim().toLowerCase();
    const matchingPlayables = enabledPlayables.filter(p => {
        if (currentPlayableFilter !== 'all' && p.type !== currentPlayableFilter) return false;
        if (!q) return true;
        const haystack = [
            p.title, p.title_fr,
            p.description, p.description_fr,
            p.type
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(q);
    });

    const isDefaultUnfiltered = currentPlayableFilter === 'all' && !q;
    const shouldCap = isDefaultUnfiltered && !playablesExpanded && matchingPlayables.length > PLAYABLES_INITIAL_CAP;
    const visiblePlayables = shouldCap ? matchingPlayables.slice(0, PLAYABLES_INITIAL_CAP) : matchingPlayables;

    const playLabel = t?.playables?.play_button || 'Play';

    if (visiblePlayables.length === 0) {
        grid.innerHTML = `<div class="playables-empty">&gt;_ ${escapeHtml(t?.playables?.empty || 'No playables match your filter.')}</div>`;
    } else {
        grid.innerHTML = visiblePlayables.map(playable => {
            const title = localizedField(playable, 'title');
            const description = localizedField(playable, 'description');
            return `
                <div class="playable-card" data-playable-id="${escapeHtml(playable.id)}" role="link" tabindex="0" aria-label="${escapeHtml(title)}">
                    <div class="playable-icon">
                        <ion-icon name="${escapeHtml(playable.icon)}" aria-hidden="true"></ion-icon>
                    </div>
                    <div class="playable-title">${escapeHtml(title)}</div>
                    <div class="playable-description">${escapeHtml(description)}</div>
                    <div class="playable-badge ${escapeHtml(playable.type)}">${escapeHtml(playable.type.toUpperCase())}</div>
                    <button type="button" class="play-button" data-playable="${escapeHtml(playable.id)}">
                        <ion-icon name="play-outline" aria-hidden="true"></ion-icon>
                        ${escapeHtml(playLabel)}
                    </button>
                </div>
            `;
        }).join('');
    }

    if (moreWrap && moreBtn) {
        if (isDefaultUnfiltered && matchingPlayables.length > PLAYABLES_INITIAL_CAP) {
            moreWrap.hidden = false;
            const labelTpl = playablesExpanded
                ? (t?.playables?.show_less || 'show fewer playables')
                : (t?.playables?.show_all || 'show all {{count}} playables');
            moreBtn.textContent = `>_ ${labelTpl.replace('{{count}}', matchingPlayables.length)}`;
            moreBtn.setAttribute('aria-expanded', String(playablesExpanded));
        } else {
            moreWrap.hidden = true;
        }
    }

    if (countSpan) {
        if (shouldCap) {
            const tpl = t?.playables?.showing_label || 'showing {{shown}} of {{total}} playables';
            countSpan.textContent = `>_ ${tpl.replace('{{shown}}', visiblePlayables.length).replace('{{total}}', matchingPlayables.length)}`;
        } else {
            const countTemplate = t?.playables?.count_label || '{{count}} playables available';
            countSpan.textContent = `>_ ${countTemplate.replace('{{count}}', matchingPlayables.length)}`;
        }
    }

    grid.querySelectorAll('.playable-card').forEach(card => {
        const playableId = parseInt(card.dataset.playableId, 10);
        card.addEventListener('click', () => openPlayable(playableId));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openPlayable(playableId);
            }
        });
    });

    grid.querySelectorAll('.play-button').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const playableId = parseInt(btn.dataset.playable, 10);
            openPlayable(playableId);
        });
    });
}

function openPlayable(playableId) {
    const playable = playablesData.find(p => p.id === playableId);
    if (!playable || !isSafeUrl(playable.path)) return;
    window.location.href = playable.path;
}

// ============================================
// Hybrid AI Assistant (Instant Local Default + Option B API Hook)
// ============================================
function detectQueryLanguage(text) {
    const lower = text.toLowerCase();
    const frenchSignals = [
        /[éèêëàâùûîïôç]/,
        /\b(bonjour|salut|merci|comment|qui|quoi|quelle|quelles|quel|quels|tes|ton|ta|vos|votre|projets|compétences|expérience|formation|parle|montre|contacte|contacter|travaille|cv|bilingue|francais|français|oui|non)\b/
    ];
    if (frenchSignals.some(rx => rx.test(lower))) return 'fr';
    return currentLanguage;
}

function generateLocalAssistantResponse(input) {
    const q = input.toLowerCase();
    const lang = detectQueryLanguage(input);
    const isFr = lang === 'fr';
    const liveProjects = projectsData.filter(p => p.status !== 'in_development');
    const enabledPlayables = [...playablesData].reverse().filter(p => p.enabled !== false);

    // 1. Specific project queries
    if (q.includes('civil') || q.includes('legal') || q.includes('juridique') || q.includes('quebec') || q.includes('québec') || q.includes('ccq')) {
        const p = projectsData.find(x => x.name.toLowerCase().includes('civil'));
        const desc = isFr ? p?.description_fr : p?.description;
        return {
            reply: isFr
                ? `Assistant Code civil du Québec : ${desc} Backend RAG FastAPI + ChromaDB + GPT-4o-mini (prévoir ~60s si Render redémarre).`
                : `Civil Code Assistant: ${desc} Built with FastAPI, ChromaDB multilingual embeddings, and GPT-4o-mini (allow ~60s if Render is waking).`,
            links: [
                ...(p?.demo ? [{ label: isFr ? 'Ouvrir la démo' : 'Open demo', href: p.demo, external: true }] : []),
                ...(p?.github ? [{ label: 'GitHub', href: p.github, external: true }] : []),
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    if (q.includes('ottawa') || q.includes('collision') || q.includes('accident') || q.includes('dbscan') || q.includes('map') || q.includes('carte')) {
        const p = projectsData.find(x => x.name.toLowerCase().includes('ottawa'));
        return {
            reply: isFr
                ? "Ottawa Collision Zones (InnovaCité 2026) : clustering spatial DBSCAN sur 94 406 dossiers de collisions (2017 à 2024), regroupant 89 % des accidents en 1 404 zones sur Google Maps."
                : "Ottawa Collision Zones (InnovaCité 2026): DBSCAN spatial clustering on 94,406 City of Ottawa collision records (2017 to 2024), grouping 89% of accidents into 1,404 interactive risk clusters.",
            links: [
                ...(p?.demo ? [{ label: isFr ? 'Ouvrir la carte' : 'Open map', href: p.demo, external: true }] : []),
                ...(p?.github ? [{ label: 'GitHub', href: p.github, external: true }] : []),
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    if (q.includes('firon') || q.includes('roof') || q.includes('toiture') || q.includes('freelance')) {
        const p = projectsData.find(x => x.name.toLowerCase().includes('firon'));
        return {
            reply: isFr
                ? "Firon AI Bot est un projet de démonstration réalisé pour une entreprise afin d'illustrer mes compétences en freelance : backend RAG FastAPI/ChromaDB avec classification d'intention et widget JS avec dictée vocale (prévoir ~60s sur Render)."
                : "Firon AI Bot is a demo project built for a company to showcase freelance capabilities: FastAPI/ChromaDB RAG backend with intent classification and a vanilla JS chat widget with speech-to-text (allow ~60s on Render).",
            links: [
                ...(p?.demo ? [{ label: isFr ? 'Ouvrir la démo' : 'Open demo', href: p.demo, external: true }] : []),
                ...(p?.github ? [{ label: 'GitHub', href: p.github, external: true }] : []),
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    if (q.includes('language') || q.includes('langue') || q.includes('bilstm') || q.includes('nlp')) {
        const p = projectsData.find(x => x.name.toLowerCase().includes('language'));
        return {
            reply: isFr
                ? "API de détection de langues : modèle de classification séquentielle BiLSTM exposé via Streamlit sur Render (prévoir ~60s de démarrage après inactivité)."
                : "Language Detection API: BiLSTM sequence classification model served through an interactive Streamlit interface on Render (allow ~60s wake-up after inactivity).",
            links: [
                ...(p?.demo ? [{ label: isFr ? 'Ouvrir la démo' : 'Open demo', href: p.demo, external: true }] : []),
                ...(p?.github ? [{ label: 'GitHub', href: p.github, external: true }] : [])
            ]
        };
    }

    if (q.includes('hotel') || q.includes('hôtel') || q.includes('promenade') || q.includes('faiss') || q.includes('qlora') || q.includes('lora') || q.includes('minilm') || q.includes('llama') || q.includes('qwen') || q.includes('fine-tun') || q.includes('finetun')) {
        const p = projectsData.find(x => x.name.toLowerCase().includes('hotel'));
        return {
            reply: isFr
                ? "Hotel RAG Assistant (Hôtel de la Promenade, Ottawa) : comparaison locale entre un assistant RAG (6 PDF, chunks de 512 car., all-MiniLM-L6-v2, FAISS k=3, Llama 3.2 3B GGUF) et Qwen2.5 3B fine-tuné via QLoRA (30 paires Q/R). QLoRA capte le ton mais invente des faits; le RAG reste privilégié en production."
                : "Hotel RAG Assistant (Hôtel de la Promenade, Ottawa): local comparison between a RAG assistant (6 PDFs, 512-char chunks, all-MiniLM-L6-v2, FAISS k=3, Llama 3.2 3B GGUF) and Qwen2.5 3B QLoRA style fine-tuning (30 FAQ pairs). QLoRA nailed the tone but invented facts; RAG won for production accuracy.",
            links: [
                ...(p?.github ? [{ label: 'GitHub', href: p.github, external: true }] : []),
                { label: '>_ shell: cat hotel', action: 'shell', target: 'cat hotel' },
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    if (q.includes('capstone') || q.includes('clinical') || q.includes('clinique')) {
        const extras = Array.isArray(profileData.extra_projects) ? profileData.extra_projects : [];
        const list = extras.map(e => `${e.name}: ${isFr ? e.summary_fr : e.summary}`).join(' | ');
        return {
            reply: isFr
                ? `Autre projet IA issu du CV : ${list}`
                : `Additional AI work from Kevin's resume: ${list}`,
            links: [
                { label: isFr ? 'Télécharger CV (EN)' : 'Download Resume', href: RESUME_PATH, external: true },
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    // 2. Resume, contact, authorization, location
    if (q.includes('resume') || q.includes('cv') || q.includes('contact') || q.includes('email') || q.includes('reach') || q.includes('hire') || q.includes('contacter') || q.includes('joindre') || q.includes('pgwp') || q.includes('visa') || q.includes('sponsor') || q.includes('permit') || q.includes('permis') || q.includes('auth')) {
        const auth = isFr ? profileData.work_auth_fr : profileData.work_auth;
        return {
            reply: isFr
                ? `Kevin est basé à Ottawa, Canada (${auth || 'bilingue FR/EN'}). Email : ${CONTACT_EMAIL}.`
                : `Kevin is based in Ottawa, Canada (${auth || 'Bilingual EN/FR'}). Email: ${CONTACT_EMAIL}.`,
            links: [
                { label: isFr ? 'Télécharger CV (EN)' : 'Download Resume', href: RESUME_PATH, external: true },
                { label: isFr ? 'Copier l\'email' : 'Copy email', action: 'copy_email' },
                { label: isFr ? 'Afficher les liens' : 'Show footer links', action: 'footer' }
            ]
        };
    }

    // 3. Experience & education
    if (q.includes('experience') || q.includes('expérience') || q.includes('education') || q.includes('formation') || q.includes('study') || q.includes('études') || q.includes('degree') || q.includes('diplôm') || q.includes('diplom') || q.includes('cité') || q.includes('cite') || q.includes('leckpa') || q.includes('gpa') || q.includes('school')) {
        const exp = (profileData.experience || [])[0];
        const edu = (profileData.education || [])[0];
        return {
            reply: isFr
                ? `Expérience : ${exp?.role || 'Full-Stack Software Engineer'} chez ${exp?.company || 'Leckpa Group SARL'} (${exp?.period || '2021 to 2023'}). Formation : ${edu?.degree_fr || edu?.degree || 'IA à La Cité'} (${edu?.school || 'La Cité'}, ${edu?.period || '2024 to 2026'}).`
                : `Experience: ${exp?.role || 'Full-Stack Software Engineer'} at ${exp?.company || 'Leckpa Group SARL'} (${exp?.period || '2021 to 2023'}). Education: ${edu?.degree || 'AI Diploma at La Cité'} (${edu?.school || 'La Cité'}, ${edu?.period || '2024 to 2026'}).`,
            links: [
                { label: isFr ? 'Télécharger CV (EN)' : 'Download Resume', href: RESUME_PATH, external: true },
                { label: isFr ? 'À propos' : 'About view', action: 'view', target: 'about' }
            ]
        };
    }

    // 4. Tech stack & skills
    if (q.includes('tech') || q.includes('stack') || q.includes('skill') || q.includes('compétence') || q.includes('competence') || q.includes('python') || q.includes('pytorch') || q.includes('tensorflow') || q.includes('langchain') || q.includes('langgraph') || q.includes('chromadb') || q.includes('docker') || q.includes('aws') || q.includes('azure') || q.includes('gcp') || q.includes('fastapi') || q.includes('framework')) {
        const aiList = (techCategories.ai_llm || []).slice(0, 8).join(', ');
        const mlList = (techCategories.ml_data || []).slice(0, 6).join(', ');
        return {
            reply: isFr
                ? `Points forts : ${aiList}; ML & données : ${mlList}; plus Docker, Kubernetes, FastAPI, Django, AWS, Azure et GCP.`
                : `Core strengths: ${aiList}; ML & data: ${mlList}; plus Docker, Kubernetes, FastAPI, Django, AWS, Azure, and GCP.`,
            links: [
                { label: isFr ? 'Ouvrir Tech Stack' : 'Open Tech Stack', action: 'view', target: 'tech' },
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' }
            ]
        };
    }

    // 5. Playables
    if (q.includes('playable') || q.includes('tool') || q.includes('outil') || q.includes('qr') || q.includes('scan') || q.includes('sentiment') || q.includes('music') || q.includes('visual') || q.includes('game') || q.includes('jeu')) {
        const names = enabledPlayables.map(p => localizedField(p, 'title')).join(', ');
        return {
            reply: isFr
                ? `Playables actifs dans le navigateur : ${names}.`
                : `Active browser playables: ${names}.`,
            links: [
                { label: isFr ? 'Aller aux Playables' : 'Jump to Playables', action: 'scroll', target: 'playables' },
                ...enabledPlayables.slice(0, 3).map(p => ({
                    label: localizedField(p, 'title'),
                    href: p.path,
                    external: false
                }))
            ]
        };
    }

    // 6. Projects / RAG / LLM overview
    if (q.includes('project') || q.includes('projet') || q.includes('rag') || q.includes('llm') || q.includes('portfolio') || q.includes('work') || q.includes('demo') || q.includes('démo') || q.includes('build')) {
        const names = liveProjects.map(p => p.name).join(', ');
        return {
            reply: isFr
                ? `Projets actifs (${liveProjects.length}) : ${names}. Chaque projet inclut un bouton « détails » avec les grandes étapes d'ingénierie.`
                : `Active projects (${liveProjects.length}): ${names}. Each item includes an expandable "details" walkthrough of the engineering steps.`,
            links: [
                { label: isFr ? 'Ouvrir Projets' : 'Open Projects', action: 'view', target: 'projects' },
                ...liveProjects.slice(0, 2).filter(p => p.demo).map(p => ({
                    label: p.name,
                    href: p.demo,
                    external: true
                }))
            ]
        };
    }

    // 7. About / Who
    if (q.includes('about') || q.includes('who') || q.includes('kevin') || q.includes('bio') || q.includes('qui') || q.includes('biling') || q.includes('french') || q.includes('français')) {
        return {
            reply: isFr
                ? "Kevin Tchinda est un ingénieur IA bilingue basé à Ottawa. Il affine des LLM avec le contexte métier, conçoit des modèles ML et développe les logiciels et pipelines associés pour les tester rapidement."
                : "Kevin Tchinda is a bilingual AI Engineer based in Ottawa. He fine-tunes LLMs with problem context, builds ML models for insights and predictions, and engineers the software and pipelines to beta-test and ship them.",
            links: [
                { label: isFr ? 'À propos' : 'About', action: 'view', target: 'about' },
                { label: isFr ? 'Voir Projets' : 'View Projects', action: 'view', target: 'projects' },
                { label: isFr ? 'Télécharger CV (EN)' : 'Download Resume', href: RESUME_PATH, external: true }
            ]
        };
    }

    // Default helpful response with navigation chips
    return {
        reply: isFr
            ? "Je peux vous orienter instantanément vers les projets IA/RAG, la stack technique, l'expérience, la formation, les playables ou le CV de Kevin."
            : "I can point you straight to Kevin's AI/RAG projects, tech stack, experience, education, playables, or resume.",
        links: [
            { label: isFr ? 'Projets' : 'Projects', action: 'view', target: 'projects' },
            { label: 'Tech Stack', action: 'view', target: 'tech' },
            { label: isFr ? 'À propos' : 'About', action: 'view', target: 'about' },
            { label: isFr ? 'CV (EN)' : 'Resume', href: RESUME_PATH, external: true }
        ]
    };
}

async function queryAssistant(question) {
    if (ASSISTANT_API_URL) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ASSISTANT_TIMEOUT_MS);
        try {
            const res = await fetch(ASSISTANT_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question,
                    lang: detectQueryLanguage(question),
                    history: assistantHistory.slice(-6)
                }),
                signal: controller.signal
            });
            clearTimeout(timer);
            if (res.ok) {
                const data = await res.json();
                if (data && typeof data.reply === 'string' && data.reply.trim()) {
                    return {
                        reply: data.reply.trim(),
                        links: Array.isArray(data.links) ? data.links : []
                    };
                }
            }
        } catch {
            clearTimeout(timer);
            // Fall through instantly to the client-side dynamic engine
        }
    }
    return generateLocalAssistantResponse(question);
}

function handleAssistantLinkAction(link, buttonEl) {
    if (link.action === 'view' && VALID_VIEWS.includes(link.target)) {
        navigateTo(link.target);
        document.getElementById('viewContainer')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (window.innerWidth <= 768) setAIPanelOpen(false);
    } else if (link.action === 'scroll' && link.target) {
        document.getElementById(link.target)?.scrollIntoView({ behavior: 'smooth' });
        if (window.innerWidth <= 768) setAIPanelOpen(false);
    } else if (link.action === 'footer') {
        setFooterVisible(true);
    } else if (link.action === 'shell') {
        openShellWorkspace({ initialCmd: link.target || 'projects' });
    } else if (link.action === 'copy_email') {
        navigator.clipboard?.writeText(CONTACT_EMAIL).catch(() => {});
        if (buttonEl) {
            const orig = buttonEl.textContent;
            buttonEl.textContent = getTranslations()?.about?.copied || 'copied!';
            setTimeout(() => { buttonEl.textContent = orig; }, 1600);
        }
    }
}

function appendUserMessage(text) {
    const messagesContainer = document.getElementById('aiMessages');
    if (!messagesContainer) return;
    const div = document.createElement('div');
    div.className = 'ai-message user';
    div.textContent = text;
    messagesContainer.appendChild(div);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function appendAssistantMessage(text, links = []) {
    const messagesContainer = document.getElementById('aiMessages');
    if (!messagesContainer) return null;

    const div = document.createElement('div');
    div.className = 'ai-message assistant';

    const promptSpan = document.createElement('span');
    promptSpan.className = 'prompt';
    promptSpan.textContent = '>_';
    div.appendChild(promptSpan);

    div.appendChild(document.createTextNode(' ' + text));

    if (Array.isArray(links) && links.length > 0) {
        const linksWrap = document.createElement('div');
        linksWrap.className = 'ai-links';

        links.forEach(link => {
            if (!link || !link.label) return;
            if (link.href && isSafeUrl(link.href)) {
                const a = document.createElement('a');
                a.className = 'ai-link-chip';
                a.href = link.href;
                a.textContent = link.label;
                if (link.external) {
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                }
                linksWrap.appendChild(a);
            } else if (link.action) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ai-link-chip';
                btn.textContent = link.label;
                btn.addEventListener('click', () => handleAssistantLinkAction(link, btn));
                linksWrap.appendChild(btn);
            }
        });

        if (linksWrap.children.length > 0) {
            div.appendChild(linksWrap);
        }
    }

    messagesContainer.appendChild(div);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    return div;
}

function resetAssistantChat() {
    assistantHistory = [];
    const messagesContainer = document.getElementById('aiMessages');
    if (!messagesContainer) return;
    messagesContainer.innerHTML = '';
    appendAssistantMessage(getTranslations()?.assistant?.greeting || 'How can I help you today?', []);
}

async function sendMessage() {
    const input = document.getElementById('aiInput');
    const messagesContainer = document.getElementById('aiMessages');
    if (!input || !messagesContainer) return;

    const question = input.value.trim();
    if (!question) return;

    appendUserMessage(question);
    assistantHistory.push({ role: 'user', content: question });
    input.value = '';

    const t = getTranslations();
    const typingDiv = appendAssistantMessage(t?.assistant?.thinking || 'Thinking...', []);

    const response = await queryAssistant(question);
    if (typingDiv) typingDiv.remove();

    appendAssistantMessage(response.reply, response.links);
    assistantHistory.push({ role: 'assistant', content: response.reply });
}

// ============================================
// Footer Toggle & Swipe Detection
// ============================================
let touchStartY = 0;

function setFooterVisible(visible) {
    const footer = document.getElementById('footer');
    if (!footer) return;
    footerVisible = visible;
    footer.classList.toggle('hidden', !visible);
    updateFooterUI();
}

function updateFooterUI() {
    const handle = document.getElementById('footerHandle');
    const note = document.getElementById('footerNote');
    const t = getTranslations();

    if (handle) {
        handle.classList.toggle('open', footerVisible);
        handle.setAttribute('aria-expanded', String(footerVisible));
        handle.setAttribute(
            'aria-label',
            footerVisible
                ? (t?.footer?.toggle_hide || 'Hide contact links')
                : (t?.footer?.toggle_show || 'Show contact links')
        );
    }

    if (note) {
        note.textContent = isTouchDevice()
            ? (t?.footer?.swipe_hint || 'Swipe down to hide · Swipe up to show')
            : (t?.footer?.desktop_hint || 'Click the handle below to toggle · or press / for commands');
    }
}

function initSwipeFooter() {
    const footer = document.getElementById('footer');
    const handle = document.getElementById('footerHandle');
    if (!footer) return;

    setFooterVisible(false);

    if (handle) {
        handle.addEventListener('click', () => {
            setFooterVisible(!footerVisible);
        });
    }

    document.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        const touchEndY = e.changedTouches[0].clientY;
        const diff = touchEndY - touchStartY;

        if (diff < -50) {
            setFooterVisible(true);
        } else if (diff > 50) {
            setFooterVisible(false);
        }
    }, { passive: true });
}

// ============================================
// AI Panel Toggle
// ============================================
function setAIPanelOpen(open) {
    const aiPanel = document.getElementById('aiPanel');
    const aiToggle = document.getElementById('aiToggle');
    if (!aiPanel) return;

    aiPanel.classList.toggle('hidden', !open);
    if (aiToggle) {
        aiToggle.setAttribute('aria-expanded', String(open));
    }
    if (open) {
        document.getElementById('aiInput')?.focus();
    }
}

function initAIPanel() {
    const aiToggle = document.getElementById('aiToggle');
    const aiPanel = document.getElementById('aiPanel');
    const aiClose = document.getElementById('aiClose');
    const aiReset = document.getElementById('aiReset');
    const aiSend = document.getElementById('aiSend');
    const aiInput = document.getElementById('aiInput');

    if (aiToggle && aiPanel) {
        aiToggle.addEventListener('click', () => {
            setAIPanelOpen(aiPanel.classList.contains('hidden'));
        });
    }

    if (aiClose) {
        aiClose.addEventListener('click', () => {
            setAIPanelOpen(false);
        });
    }

    if (aiReset) {
        aiReset.addEventListener('click', resetAssistantChat);
    }

    if (aiSend) {
        aiSend.addEventListener('click', sendMessage);
    }

    if (aiInput) {
        aiInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && aiPanel && !aiPanel.classList.contains('hidden')) {
            setAIPanelOpen(false);
        }
    });

    // Click outside to close on mobile
    document.addEventListener('click', (e) => {
        if (window.innerWidth > 768) return;
        if (!aiPanel || aiPanel.classList.contains('hidden')) return;
        if (aiPanel.contains(e.target) || aiToggle?.contains(e.target)) return;
        setAIPanelOpen(false);
    });
}

// ============================================
// Global Navigation & Shortcuts
// ============================================
function initGlobalControls() {
    const logoLink = document.getElementById('logoLink');
    if (logoLink) {
        logoLink.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo('whoami');
        });
    }

    const langToggle = document.getElementById('langToggle');
    if (langToggle) {
        langToggle.addEventListener('click', () => {
            setLanguage(currentLanguage === 'en' ? 'fr' : 'en');
        });
    }

    const playablesSearch = document.getElementById('playablesSearch');
    if (playablesSearch) {
        playablesSearch.addEventListener('input', (e) => {
            playablesSearchQuery = e.target.value;
            renderPlayables();
        });
    }

    const playablesMoreBtn = document.getElementById('playablesMoreBtn');
    if (playablesMoreBtn) {
        playablesMoreBtn.addEventListener('click', () => {
            playablesExpanded = !playablesExpanded;
            renderPlayables();
        });
    }

    window.addEventListener('hashchange', () => {
        if (isShellHash()) {
            if (!shellOpen) openShellWorkspace({ updateHash: false });
            return;
        }
        if (shellOpen) {
            closeShellWorkspace({ updateHash: false });
        }
        const nextView = getViewFromHash();
        if (nextView !== currentView) {
            navigateTo(nextView, { updateHash: false });
        }
    });

    // Press / anywhere outside inputs to open the inline command prompt
    document.addEventListener('keydown', (e) => {
        if (shellOpen) return;
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;
        e.preventDefault();
        commandBarOpen = true;
        renderCurrentView();
        document.getElementById('viewContainer')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
}

// ============================================
// >_ shell Split-Pane Workspace Layer
// ============================================
function updateShellUI() {
    const s = getTranslations()?.shell || {};
    const titleEl = document.getElementById('shellTitle');
    const exitLabel = document.getElementById('shellExitLabel');
    const inputEl = document.getElementById('shellInput');
    const termBtn = document.getElementById('shellMobileTermBtn');
    const inspBtn = document.getElementById('shellMobileInspBtn');

    if (titleEl) titleEl.textContent = s.title || 'kevin.tchinda / shell';
    if (exitLabel) exitLabel.textContent = s.exit || 'Exit';
    if (inputEl) inputEl.placeholder = s.prompt_placeholder || 'type a command... (Tab to complete)';
    if (termBtn) termBtn.textContent = s.tab_terminal || 'Terminal';
    if (inspBtn) inspBtn.textContent = s.tab_inspector || 'Inspector';

    const panes = s.panes || {};
    document.querySelectorAll('#shellQuickTabs .shell-tab').forEach(tab => {
        const cmd = tab.dataset.shellCmd;
        if (cmd && panes[cmd]) tab.textContent = panes[cmd];
        tab.classList.toggle('active', cmd === shellActiveTab);
    });
}

function setShellMobilePane(pane) {
    const body = document.getElementById('shellBody');
    if (body) body.setAttribute('data-mobile-pane', pane);
    document.querySelectorAll('.shell-mobile-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mobilePane === pane);
    });
}

function appendShellLog(kind, text, links = []) {
    const log = document.getElementById('shellLog');
    if (!log) return;

    const div = document.createElement('div');
    if (kind === 'cmd') {
        div.className = 'shell-entry-cmd';
        const prompt = document.createElement('span');
        prompt.className = 'prompt';
        prompt.textContent = '>_ ';
        div.appendChild(prompt);
        div.appendChild(document.createTextNode(text));
    } else {
        div.className = kind === 'err' ? 'shell-entry-err' : (kind === 'muted' ? 'shell-entry-muted' : 'shell-entry-out');
        div.textContent = text;
    }

    if (Array.isArray(links) && links.length) {
        const row = document.createElement('div');
        row.className = 'shell-entry-links';
        links.forEach(item => {
            if (!item || !item.label) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'shell-inline-link';
            btn.textContent = item.label;
            btn.addEventListener('click', () => {
                if (item.cmd) executeShellCommand(item.cmd);
            });
            row.appendChild(btn);
        });
        div.appendChild(row);
    }

    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
}

function findProjectByQuery(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return null;
    return projectsData.find(p => p.name.toLowerCase().includes(q)) || null;
}

function renderShellInspector(mode, payload = null) {
    const inspector = document.getElementById('shellInspector');
    if (!inspector) return;

    const t = getTranslations();
    const s = t?.shell || {};
    shellActiveTab = mode === 'project' ? 'projects' : mode;
    updateShellUI();

    if (mode === 'projects') {
        shellLastProject = null;
        const shipped = projectsData.filter(p => p.status !== 'in_development');
        const statusLabels = t?.projects?.status || {};
        inspector.innerHTML = `
            <div class="command-header"><span class="command-text">&gt;_ ${escapeHtml(t?.projects?.command || 'projects --list')}</span></div>
            <div class="shell-inspector-list">
                ${shipped.map(p => {
                    const desc = localizedField(p, 'description');
                    const statusKey = p.status || '';
                    const statusLabel = statusLabels[statusKey] || statusKey;
                    return `
                        <div class="shell-project-card" data-shell-project="${escapeHtml(p.name)}" role="button" tabindex="0">
                            <div class="project-header-row">
                                <div class="project-name"><ion-icon name="document-text-outline" aria-hidden="true"></ion-icon> ${escapeHtml(p.name)}</div>
                                ${statusLabel ? `<span class="project-status ${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>` : ''}
                            </div>
                            ${desc ? `<p class="project-description" style="margin-left:0;">${escapeHtml(desc)}</p>` : ''}
                            ${p.render_wakeup ? `<div class="project-wakeup" style="margin-left:0;" data-wakeup-url="${escapeHtml(p.wakeup_url || '')}"><span class="health-dot checking" aria-hidden="true"></span><span class="health-label">${escapeHtml(getHealthLabel('unknown'))}</span></div>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        inspector.querySelectorAll('.shell-project-card').forEach(card => {
            const name = card.dataset.shellProject;
            const openIt = () => executeShellCommand(`cat ${name.split(' ')[0].toLowerCase()}`);
            card.addEventListener('click', openIt);
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openIt();
                }
            });
        });
        refreshRenderHealthDots(inspector);
    } else if (mode === 'project' && payload) {
        shellLastProject = payload;
        const p = payload;
        const desc = localizedField(p, 'description');
        const note = localizedField(p, 'note');
        const detailsList = currentLanguage === 'fr' && Array.isArray(p.details_fr)
            ? p.details_fr
            : (Array.isArray(p.details) ? p.details : []);
        const statusLabels = t?.projects?.status || {};
        const statusKey = p.status || '';
        const statusLabel = statusLabels[statusKey] || statusKey;
        const hasGithub = isSafeUrl(p.github);
        const hasDemo = isSafeUrl(p.demo);
        inspector.innerHTML = `
            <div class="command-header">
                <span class="command-text">&gt;_ cat ${escapeHtml(p.name.toLowerCase().replace(/\s+/g, '-'))}</span>
                <button type="button" class="shell-inline-link" id="shellBackToProjects">&larr; ${escapeHtml(t?.projects?.filters?.all || 'All')}</button>
            </div>
            <div class="shell-inspector-card">
                <div class="project-header-row">
                    <div class="whoami-name" style="font-size:18px;margin-bottom:0;">${escapeHtml(p.name)}</div>
                    ${statusLabel ? `<span class="project-status ${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>` : ''}
                </div>
                ${desc ? `<p class="about-bio" style="margin-top:0.5rem;">${escapeHtml(desc)}</p>` : ''}
                ${note ? `<p class="project-note" style="margin-left:0;">${escapeHtml(note)}</p>` : ''}
                ${Array.isArray(p.tech) && p.tech.length ? `<div class="project-tech" style="margin-left:0;">${p.tech.map(tech => `<span class="tech-badge">${escapeHtml(tech)}</span>`).join('')}</div>` : ''}
                ${p.render_wakeup ? `<div class="project-wakeup" style="margin-left:0;" data-wakeup-url="${escapeHtml(p.wakeup_url || '')}"><span class="health-dot checking" aria-hidden="true"></span><span class="health-label">${escapeHtml(getHealthLabel('unknown'))}</span></div>` : ''}
                <div class="project-links" style="margin-top:0.85rem;margin-left:0;">
                    ${hasGithub ? `<a href="${escapeHtml(p.github)}" target="_blank" rel="noopener noreferrer" class="project-link"><ion-icon name="logo-github" aria-hidden="true"></ion-icon> GitHub</a>` : ''}
                    ${hasDemo ? `<a href="${escapeHtml(p.demo)}" target="_blank" rel="noopener noreferrer" class="project-link"><ion-icon name="play-outline" aria-hidden="true"></ion-icon> Demo</a>` : ''}
                </div>
            </div>
            ${(p.pipeline || p.alt_pipeline) ? `<div class="shell-inspector-card">${renderProjectPipelinesHtml(p)}</div>` : ''}
            ${detailsList.length ? `<div class="shell-inspector-card"><ul class="project-details-list">${detailsList.map(st => `<li>${escapeHtml(st)}</li>`).join('')}</ul></div>` : ''}
        `;
        document.getElementById('shellBackToProjects')?.addEventListener('click', () => renderShellInspector('projects'));
        refreshRenderHealthDots(inspector);
    } else if (mode === 'tech') {
        const categoriesHtml = Object.entries(techCategories).map(([key, items]) => {
            const name = t?.tech?.categories?.[key] || key.replace(/_/g, ' & ').toUpperCase();
            return `
                <div class="tech-category">
                    <h3>${escapeHtml(name)}</h3>
                    <div class="tech-badges">${(Array.isArray(items) ? items : []).map(it => `<span class="tech-badge">${escapeHtml(it)}</span>`).join('')}</div>
                </div>
            `;
        }).join('');
        inspector.innerHTML = `<div class="command-header"><span class="command-text">&gt;_ ${escapeHtml(t?.tech?.command || 'tech --stack')}</span></div><div class="shell-inspector-card">${categoriesHtml}</div>`;
    } else if (mode === 'about') {
        const edu = (profileData.education || []).map(e => `<li>${escapeHtml(currentLanguage === 'fr' ? (e.degree_fr || e.degree) : e.degree)}; ${escapeHtml(e.school)} (${escapeHtml(e.period)})</li>`).join('');
        const exp = (profileData.experience || []).map(e => `<li>${escapeHtml(e.role)}; ${escapeHtml(e.company)} (${escapeHtml(e.period)})</li>`).join('');
        inspector.innerHTML = `
            <div class="command-header"><span class="command-text">&gt;_ ${escapeHtml(t?.about?.command || 'about --me')}</span></div>
            <div class="shell-inspector-card">
                <div class="about-name">${escapeHtml(t?.whoami?.name || 'Kevin Tchinda')}</div>
                <div class="about-title">${escapeHtml(t?.whoami?.title || 'AI Engineer')}</div>
                <div class="about-bio">${escapeHtml(t?.about?.bio || '')}</div>
                <div class="about-details">
                    <div>${escapeHtml(t?.about?.location || '')}</div>
                    <div>${escapeHtml(CONTACT_EMAIL)}</div>
                </div>
                <a href="${RESUME_PATH}" target="_blank" rel="noopener noreferrer" class="resume-button">
                    <ion-icon name="document-text-outline" aria-hidden="true"></ion-icon>
                    ${escapeHtml(t?.about?.resume_button || 'Download Resume')}
                </a>
            </div>
            ${exp ? `<div class="shell-inspector-card"><div class="pipeline-label">&gt;_ experience</div><ul class="project-details-list">${exp}</ul></div>` : ''}
            ${edu ? `<div class="shell-inspector-card"><div class="pipeline-label">&gt;_ education</div><ul class="project-details-list">${edu}</ul></div>` : ''}
        `;
    } else if (mode === 'resume') {
        inspector.innerHTML = `
            <div class="shell-resume-wrap">
                <div class="command-header">
                    <span class="command-text">&gt;_ resume.pdf</span>
                    <a href="${RESUME_PATH}" target="_blank" rel="noopener noreferrer" class="shell-inline-link">${escapeHtml(s.open_pdf || 'Open PDF in new tab')}</a>
                </div>
                <iframe class="shell-resume-frame" src="${RESUME_PATH}" title="Kevin Tchinda Resume PDF"></iframe>
            </div>
        `;
    } else if (mode === 'playables') {
        const enabled = [...playablesData].reverse().filter(p => p.enabled !== false);
        inspector.innerHTML = `
            <div class="command-header"><span class="command-text">&gt;_ ${escapeHtml(t?.playables?.command || 'playables --list')}</span></div>
            <div class="shell-inspector-list">
                ${enabled.map(p => `
                    <a href="${escapeHtml(p.path)}" class="shell-project-card" style="text-decoration:none;">
                        <div class="project-name"><ion-icon name="${escapeHtml(p.icon)}" aria-hidden="true"></ion-icon> ${escapeHtml(localizedField(p, 'title'))}</div>
                        <p class="project-description" style="margin-left:0;">${escapeHtml(localizedField(p, 'description'))}</p>
                    </a>
                `).join('')}
            </div>
        `;
    } else if (mode === 'ai') {
        inspector.innerHTML = `
            <div class="command-header"><span class="command-text">&gt;_ ai --chat</span></div>
            <div class="shell-inspector-card" id="shellAiThread">
                <p class="about-bio">${escapeHtml(payload?.reply || t?.assistant?.greeting || 'Ask me anything about Kevin.')}</p>
                <div class="ai-links" id="shellAiLinks"></div>
            </div>
            <form class="shell-ai-form" id="shellAiForm" autocomplete="off">
                <input type="text" id="shellAiInput" placeholder="${escapeHtml(t?.assistant?.placeholder || 'Ask about projects, skills, resume...')}">
                <button type="submit" class="btn-primary-small">${escapeHtml(t?.assistant?.send || 'Send')}</button>
            </form>
        `;
        const linksEl = document.getElementById('shellAiLinks');
        if (linksEl && Array.isArray(payload?.links)) {
            payload.links.forEach(link => {
                if (!link?.label) return;
                if (link.href && isSafeUrl(link.href)) {
                    const a = document.createElement('a');
                    a.className = 'ai-link-chip';
                    a.href = link.href;
                    a.textContent = link.label;
                    if (link.external) {
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                    }
                    linksEl.appendChild(a);
                } else if (link.action) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'ai-link-chip';
                    btn.textContent = link.label;
                    btn.addEventListener('click', () => {
                        if (link.action === 'view') renderShellInspector(link.target === 'whoami' ? 'about' : link.target);
                        else if (link.action === 'scroll' && link.target === 'playables') renderShellInspector('playables');
                        else if (link.action === 'shell' && link.target) executeShellCommand(link.target);
                        else handleAssistantLinkAction(link, btn);
                    });
                    linksEl.appendChild(btn);
                }
            });
        }
        document.getElementById('shellAiForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const inp = document.getElementById('shellAiInput');
            const q = inp?.value.trim();
            if (!q) return;
            await executeShellCommand(`ask ${q}`);
        });
    }
}

async function executeShellCommand(raw) {
    const input = String(raw || '').trim();
    const s = getTranslations()?.shell || {};
    if (!input) return;

    shellHistory.push(input);
    shellHistoryIndex = shellHistory.length;
    appendShellLog('cmd', input);

    const lower = input.toLowerCase();

    if (lower === 'clear') {
        const log = document.getElementById('shellLog');
        if (log) log.innerHTML = '';
        return;
    }
    if (lower === 'exit' || lower === 'quit') {
        closeShellWorkspace();
        return;
    }
    if (lower === 'help') {
        appendShellLog('out', s.help_text || 'Commands: help · whoami · ls / projects · cat <name> · tech · about · resume · playables · ask <question> · lang en|fr · contact · clear · exit');
        return;
    }
    if (lower === 'ls' || lower === 'projects') {
        const shipped = projectsData.filter(p => p.status !== 'in_development');
        renderShellInspector('projects');
        setShellMobilePane('inspector');
        appendShellLog(
            'out',
            `${shipped.length} projects:`,
            shipped.map(p => ({ label: p.name, cmd: `cat ${p.name.split(' ')[0].toLowerCase()}` }))
        );
        return;
    }
    if (lower.startsWith('cat ') || lower.startsWith('open ')) {
        const q = input.slice(input.indexOf(' ') + 1).trim();
        if (!q) {
            appendShellLog('err', s.cat_empty || 'Usage: cat <project-name>');
            return;
        }
        const match = findProjectByQuery(q);
        if (!match) {
            appendShellLog('err', s.project_not_found || 'Project not found. Run ls to see available projects.');
            return;
        }
        renderShellInspector('project', match);
        setShellMobilePane('inspector');
        appendShellLog('out', `Inspecting ${match.name}${match.pipeline ? ' (pipeline + details)' : ''}.`);
        return;
    }
    if (lower === 'cat' || lower === 'open') {
        appendShellLog('err', s.cat_empty || 'Usage: cat <project-name>');
        return;
    }
    if (lower === 'tech' || lower === 'stack') {
        renderShellInspector('tech');
        setShellMobilePane('inspector');
        appendShellLog('out', 'Loaded tech.json in inspector.');
        return;
    }
    if (lower === 'about' || lower === 'whoami') {
        renderShellInspector('about');
        setShellMobilePane('inspector');
        appendShellLog('out', 'Kevin Tchinda; AI Engineer; Ottawa, Canada (EN/FR).');
        return;
    }
    if (lower === 'resume' || lower === 'cv') {
        renderShellInspector('resume');
        setShellMobilePane('inspector');
        appendShellLog('out', 'Opened Kevin_Tchinda_Resume.pdf in inspector.');
        return;
    }
    if (lower === 'playables') {
        renderShellInspector('playables');
        setShellMobilePane('inspector');
        appendShellLog('out', 'Loaded active playables in inspector.');
        return;
    }
    if (lower === 'ai') {
        renderShellInspector('ai', { reply: getTranslations()?.assistant?.greeting || 'Ask anything about Kevin.', links: [] });
        setShellMobilePane('inspector');
        return;
    }
    if (lower === 'ask') {
        appendShellLog('err', s.ask_empty || 'Usage: ask <your question>');
        return;
    }
    if (lower.startsWith('ask ')) {
        const question = input.slice(4).trim();
        const res = await queryAssistant(question);
        appendShellLog('out', res.reply);
        renderShellInspector('ai', res);
        setShellMobilePane('inspector');
        return;
    }
    if (lower === 'lang en' || lower === 'lang fr') {
        const target = lower.endsWith('fr') ? 'fr' : 'en';
        setLanguage(target);
        if (shellLastProject) renderShellInspector('project', shellLastProject);
        else renderShellInspector(shellActiveTab);
        appendShellLog('out', target === 'fr' ? 'Langue : Français.' : 'Language: English.');
        return;
    }
    if (lower === 'contact') {
        appendShellLog('out', `Email: ${CONTACT_EMAIL} | GitHub: ${profileData.github || 'https://github.com/kevin-tchinda'} | LinkedIn: ${profileData.linkedin || 'https://linkedin.com/in/kevinntchinda'}`);
        return;
    }

    appendShellLog('err', s.unknown || 'Unknown command. Type help for available commands.');
}

function handleShellAutocomplete(inputEl) {
    const val = inputEl.value;
    const parts = val.trimStart().split(/\s+/);
    if (parts.length <= 1) {
        const prefix = (parts[0] || '').toLowerCase();
        const match = SHELL_COMMANDS.find(c => c.startsWith(prefix));
        if (match) inputEl.value = match + (['cat', 'open', 'ask', 'lang'].includes(match) ? ' ' : '');
    } else if (parts[0].toLowerCase() === 'cat' || parts[0].toLowerCase() === 'open') {
        const prefix = parts.slice(1).join(' ').toLowerCase();
        const match = projectsData.find(p => p.name.toLowerCase().startsWith(prefix));
        if (match) inputEl.value = `${parts[0]} ${match.name.split(' ')[0].toLowerCase()}`;
    } else if (parts[0].toLowerCase() === 'lang') {
        const prefix = (parts[1] || '').toLowerCase();
        if ('fr'.startsWith(prefix)) inputEl.value = 'lang fr';
        else if ('en'.startsWith(prefix)) inputEl.value = 'lang en';
    }
}

function openShellWorkspace({ updateHash = true, initialCmd = null } = {}) {
    const overlay = document.getElementById('shellOverlay');
    const toggle = document.getElementById('shellToggle');
    if (!overlay) return;

    shellOpen = true;
    overlay.hidden = false;
    document.body.classList.add('shell-open');
    toggle?.setAttribute('aria-expanded', 'true');
    updateShellUI();

    if (updateHash && window.location.hash !== '#shell') {
        history.pushState(null, '', '#shell');
    }

    if (!shellInitialized) {
        shellInitialized = true;
        const s = getTranslations()?.shell || {};
        appendShellLog('muted', s.welcome || 'Interactive workspace loaded from live portfolio JSON. Type help or click a pane tab above.');
        appendShellLog('muted', s.tip || 'Try: ls, cat hotel, tech, resume, ask rag projects');
        renderShellInspector('projects');
    }

    if (initialCmd) {
        executeShellCommand(initialCmd);
    }

    setTimeout(() => document.getElementById('shellInput')?.focus(), 40);
}

function closeShellWorkspace({ updateHash = true } = {}) {
    const overlay = document.getElementById('shellOverlay');
    const toggle = document.getElementById('shellToggle');
    if (!overlay) return;

    shellOpen = false;
    overlay.hidden = true;
    document.body.classList.remove('shell-open');
    toggle?.setAttribute('aria-expanded', 'false');

    if (updateHash && isShellHash()) {
        history.pushState(null, '', currentView === 'whoami' ? '#whoami' : `#${currentView}`);
    }
    toggle?.focus();
}

function initShellWorkspace() {
    document.getElementById('shellToggle')?.addEventListener('click', () => {
        if (shellOpen) closeShellWorkspace();
        else openShellWorkspace();
    });

    document.getElementById('shellExit')?.addEventListener('click', () => closeShellWorkspace());

    document.querySelectorAll('#shellQuickTabs .shell-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const cmd = tab.dataset.shellCmd;
            if (cmd) executeShellCommand(cmd);
        });
    });

    document.querySelectorAll('.shell-mobile-tab').forEach(btn => {
        btn.addEventListener('click', () => setShellMobilePane(btn.dataset.mobilePane));
    });

    const form = document.getElementById('shellPromptForm');
    const input = document.getElementById('shellInput');
    if (form && input) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const val = input.value;
            input.value = '';
            executeShellCommand(val);
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                handleShellAutocomplete(input);
            } else if (e.key === 'ArrowUp') {
                if (shellHistory.length === 0) return;
                e.preventDefault();
                shellHistoryIndex = Math.max(0, shellHistoryIndex - 1);
                input.value = shellHistory[shellHistoryIndex] || '';
            } else if (e.key === 'ArrowDown') {
                if (shellHistory.length === 0) return;
                e.preventDefault();
                shellHistoryIndex = Math.min(shellHistory.length, shellHistoryIndex + 1);
                input.value = shellHistoryIndex >= shellHistory.length ? '' : (shellHistory[shellHistoryIndex] || '');
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && shellOpen) {
            closeShellWorkspace();
        }
    });
}

// ============================================
// Initialize
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    initGlobalControls();
    initSwipeFooter();
    initAIPanel();
    initShellWorkspace();
    fetchData();
});
