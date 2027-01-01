const App = {
    published: [],
    upcoming: [],
    index: [],
    stats: null,
    md: null,
    currentSort: { field: 'published_date', dir: 'desc' },
    currentPage: 1,
    pageSize: 50,
    filters: { search: '', vendor: '', cvss: '', cve: '', deadline: '' },
    debounceTimer: null,

    async init() {
        this.md = window.markdownit({ html: false, linkify: true, breaks: true });
        const year = document.querySelector('[data-year]');
        if (year) year.textContent = new Date().getFullYear();
        await this.loadData();
        window.addEventListener('hashchange', () => this.route());
        this.route();
    },

    async loadData() {
        const [published, upcoming, index, stats] = await Promise.all([
            fetch('/data/published.json').then(r => r.ok ? r.json() : []),
            fetch('/data/upcoming.json').then(r => r.ok ? r.json() : []),
            fetch('/data/index.json').then(r => r.ok ? r.json() : []),
            fetch('/data/stats.json').then(r => r.ok ? r.json() : null),
        ]);
        this.published = published;
        this.upcoming = upcoming;
        this.index = index;
        this.stats = stats;
    },

    route() {
        const hash = location.hash || '#/published';
        // An advisory page belongs to the Published tab.
        const current = hash.startsWith('#/advisory/') ? 'published' : hash.slice(2).split(/[/?]/)[0];
        document.querySelectorAll('.sd-tabs a[data-nav]').forEach(link => {
            if (link.dataset.nav === current) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        if (hash.startsWith('#/advisory/')) return this.showDetail(hash.split('/')[2]);
        if (hash.startsWith('#/stats')) { this.setTitle('Stats'); return this.showStats(); }
        if (hash.startsWith('#/upcoming')) { this.setTitle('Upcoming'); return this.showList('upcoming'); }
        this.setTitle('');
        return this.showList('published');
    },

    // Browser tab title: "<page> · ZDI advisories", or the site title on the first page.
    setTitle(page) {
        const site = 'ZDI advisories';
        document.title = page ? `${page} · ${site}` : `${site} · Shantanu Ghumade`;
    },

    // A click anywhere on a row opens it. A click on the link itself, or with a modifier key, is left to the browser.
    rowClick(event, href) {
        if (event.target.closest('a') || event.metaKey || event.ctrlKey || event.shiftKey) return;
        location.hash = href;
    },

    resetListStateIfNeeded(kind) {
        const defaultSort = kind === 'published' ? 'published_date' : 'deadline';
        if (this.activeKind !== kind) {
            this.activeKind = kind;
            this.currentSort = { field: defaultSort, dir: 'desc' };
            this.currentPage = 1;
            this.filters = { search: '', vendor: '', cvss: '', cve: '', deadline: '' };
        }
    },

    showList(kind) {
        this.resetListStateIfNeeded(kind);
        const focusState = this.captureFilterFocus();
        const records = kind === 'published' ? this.published : this.upcoming;
        const filtered = this.filterRecords(records, kind);
        const sorted = this.sortRecords(filtered);
        const totalPages = Math.max(1, Math.ceil(sorted.length / this.pageSize));
        this.currentPage = Math.min(this.currentPage, totalPages);
        const page = sorted.slice((this.currentPage - 1) * this.pageSize, this.currentPage * this.pageSize);
        const vendors = [...new Set(records.map(r => r.vendor).filter(Boolean))].sort();

        document.getElementById('app').innerHTML = `
            <h1 class="sd-h1">${kind === 'published' ? 'Published advisories' : 'Upcoming advisories'}</h1>
            <div class="stats-bar sd-stats">
                ${Components.statCard('Published', this.published.length)}
                ${Components.statCard('Upcoming', this.upcoming.length)}
                ${Components.statCard('CVSS 7+ (all)', (this.index || []).filter(r => Number(r.cvss) >= 7).length)}
                ${Components.statCard(kind === 'published' ? 'Published vendor names' : 'Upcoming vendor names', vendors.length)}
            </div>
            ${this.filtersHtml(kind, vendors)}
            <div class="result-count">${filtered.length ? `Showing ${(this.currentPage - 1) * this.pageSize + 1}–${(this.currentPage - 1) * this.pageSize + page.length} of ${filtered.length} advisories` : 'No advisories match your filters.'}</div>
            <div class="table-wrapper sd-table-wrap">${kind === 'published' ? this.publishedTable(page) : this.upcomingTable(page)}</div>
            <div id="pagination"></div>
        `;
        if (totalPages > 1) {
            document.getElementById('pagination').appendChild(Components.pagination(this.currentPage, totalPages, p => {
                this.currentPage = p;
                this.showList(kind);
            }));
        }
        this.restoreFilterFocus(focusState);
    },

    filtersHtml(kind, vendors) {
        return `
            <div class="filters">
                <input class="search-box sd-field" data-filter="search" type="search" placeholder="Search IDs, title, vendor, CVE, summary..." value="${Components.escapeHtml(this.filters.search)}" oninput="App.onFilterDebounced('search', this.value)">
                <select class="sd-field" data-filter="vendor" onchange="App.onFilter('vendor', this.value)">
                    <option value="">All Vendors</option>
                    ${vendors.map(v => `<option value="${Components.escapeHtml(v)}" ${this.filters.vendor === v ? 'selected' : ''}>${Components.escapeHtml(v)}</option>`).join('')}
                </select>
                <select class="sd-field" data-filter="cvss" onchange="App.onFilter('cvss', this.value)">
                    <option value="">All CVSS</option>
                    ${['critical', 'high', 'medium', 'low', 'unknown'].map(v => `<option value="${v}" ${this.filters.cvss === v ? 'selected' : ''}>${v === 'unknown' ? 'no score' : v}</option>`).join('')}
                </select>
                ${kind === 'published' ? `
                    <select class="sd-field" data-filter="cve" onchange="App.onFilter('cve', this.value)">
                        <option value="">All CVE States</option>
                        <option value="present" ${this.filters.cve === 'present' ? 'selected' : ''}>CVE present</option>
                        <option value="missing" ${this.filters.cve === 'missing' ? 'selected' : ''}>CVE missing</option>
                    </select>` : `
                    <select class="sd-field" data-filter="deadline" onchange="App.onFilter('deadline', this.value)">
                        <option value="">All Deadlines</option>
                        <option value="past_due" ${this.filters.deadline === 'past_due' ? 'selected' : ''}>Past due</option>
                        <option value="due_soon" ${this.filters.deadline === 'due_soon' ? 'selected' : ''}>Due soon</option>
                        <option value="future" ${this.filters.deadline === 'future' ? 'selected' : ''}>Future</option>
                    </select>`}
                ${Object.values(this.filters).some(Boolean) ? `<button class="sd-btn-quiet" onclick="App.clearFilters()">Clear filters</button>` : ''}
            </div>
        `;
    },

    captureFilterFocus() {
        const active = document.activeElement;
        if (!active || !active.dataset || !active.dataset.filter) return null;
        return {
            filter: active.dataset.filter,
            selectionStart: active.selectionStart,
            selectionEnd: active.selectionEnd,
        };
    },

    restoreFilterFocus(focusState) {
        if (!focusState) return;
        const next = document.querySelector(`[data-filter="${focusState.filter}"]`);
        if (!next) return;
        next.focus();
        if (typeof next.setSelectionRange === 'function' && focusState.selectionStart !== null) {
            next.setSelectionRange(focusState.selectionStart, focusState.selectionEnd);
        }
    },

    publishedTable(records) {
        return `<table class="sd-table"><thead><tr>
            ${this.th('zdi_id', 'ZDI ID')} ${this.th('title', 'Title')} ${this.th('vendor', 'Vendor')} ${this.th('cve', 'CVE')}
            ${this.th('cvss', 'CVSS')} ${this.th('published_date', 'Published')}
        </tr></thead><tbody>${records.map(r => `
            <tr data-href="#/advisory/${r.zdi_id}" onclick="App.rowClick(event, '#/advisory/${r.zdi_id}')">
                <td class="id-cell sd-num">${Components.escapeHtml(r.zdi_id)}</td>
                <td class="title-cell"><a class="sd-rowlink" href="#/advisory/${r.zdi_id}">${Components.escapeHtml(r.title)}</a></td>
                <td>${Components.escapeHtml(r.vendor || 'N/A')}</td>
                <td class="sd-num">${Components.escapeHtml(r.cve || 'N/A')}</td>
                <td>${Components.cvssBadge(r.cvss)}</td>
                <td class="sd-num">${Components.formatDate(r.published_date)}</td>
            </tr>`).join('')}</tbody></table>`;
    },

    upcomingTable(records) {
        return `<table class="sd-table"><thead><tr>
            ${this.th('zdi_can', 'ZDI-CAN')} ${this.th('vendor', 'Vendor')} ${this.th('cvss', 'CVSS')}
            ${this.th('reported_date', 'Reported')} ${this.th('deadline', 'Deadline')} ${this.th('discoverer', 'Discoverer')}
        </tr></thead><tbody>${records.map(r => `
            <tr>
                <td class="id-cell sd-num">${Components.escapeHtml(r.zdi_can)}</td>
                <td>${Components.escapeHtml(r.vendor || 'N/A')}</td>
                <td>${Components.cvssBadge(r.cvss)}</td>
                <td class="sd-num">${Components.formatDate(r.reported_date)}</td>
                <td class="sd-num">${Components.formatDate(r.deadline)}</td>
                <td class="title-cell">${Components.escapeHtml(r.discoverer || 'N/A')}</td>
            </tr>`).join('')}</tbody></table>`;
    },

    th(field, label) {
        const arrow = this.currentSort.field === field ? (this.currentSort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕';
        return `<th class="sortable" onclick="App.onSort('${field}')">${label}${arrow}</th>`;
    },

    filterRecords(records, kind) {
        return records.filter(r => {
            const haystack = Object.values(r).join(' ').toLowerCase();
            if (this.filters.search && !haystack.includes(this.filters.search.toLowerCase())) return false;
            if (this.filters.vendor && r.vendor !== this.filters.vendor) return false;
            if (this.filters.cvss && Components.cvssBand(r.cvss) !== this.filters.cvss) return false;
            if (kind === 'published' && this.filters.cve === 'present' && !r.cve) return false;
            if (kind === 'published' && this.filters.cve === 'missing' && r.cve) return false;
            if (kind === 'upcoming' && this.filters.deadline && this.deadlineState(r.deadline) !== this.filters.deadline) return false;
            return true;
        });
    },

    sortRecords(records) {
        const { field, dir } = this.currentSort;
        return [...records].sort((a, b) => {
            const result = Components.compareValues(a[field] ?? '', b[field] ?? '');
            return dir === 'asc' ? result : -result;
        });
    },

    deadlineState(deadline) {
        if (!deadline) return 'unknown';
        const days = (new Date(deadline) - new Date()) / 86400000;
        if (days < 0) return 'past_due';
        if (days <= 30) return 'due_soon';
        return 'future';
    },

    onSort(field) {
        this.currentSort = this.currentSort.field === field
            ? { field, dir: this.currentSort.dir === 'asc' ? 'desc' : 'asc' }
            : { field, dir: 'asc' };
        this.currentPage = 1;
        this.showList(this.activeKind || 'published');
    },

    onFilter(key, value) {
        this.filters[key] = value;
        this.currentPage = 1;
        this.showList(this.activeKind || 'published');
    },

    onFilterDebounced(key, value) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.onFilter(key, value), 120);
    },

    clearFilters() {
        this.filters = { search: '', vendor: '', cvss: '', cve: '', deadline: '' };
        this.currentPage = 1;
        this.showList(this.activeKind || 'published');
    },

    async showDetail(id) {
        const app = document.getElementById('app');
        app.innerHTML = '<p class="loading-initial">Loading advisory...</p>';
        const notFound = () => { app.innerHTML = '<a href="#/published" class="sd-back">Back to advisories</a><p>Advisory not found.</p>'; };

        const indexRecord = (this.index || []).find(r => r.id === id);
        const year = indexRecord && indexRecord.published_date ? indexRecord.published_date.slice(0, 4) : null;
        if (!year) return notFound();

        const chunkRes = await fetch(`/data/advisories/${year}.json`);
        if (!chunkRes.ok) return notFound();

        const chunk = await chunkRes.json();
        const detail = chunk[id];
        if (!detail) return notFound();

        this.setTitle(`${detail.zdi_id}: ${detail.title}`);
        const list = values => (values || []).join(', ');
        const metaItems = [
            this.meta('ZDI ID', detail.zdi_id),
            this.meta('ZDI-CAN', detail.zdi_can),
            this.meta('CVE', this.cveText(detail)),
            `<div><dt>CVSS</dt><dd>${Components.cvssBadge(detail.cvss)}</dd></div>`,
            this.meta('Vendor', list(detail.affected_vendors)),
            this.meta('Product', list(detail.affected_products)),
            this.meta('Published', detail.advisory_date),
            this.meta('Updated', detail.updated_date),
            this.meta('Credit', detail.credit),
            this.meta('CVSS vector', detail.cvss_vector),
        ];
        app.innerHTML = `
            <div class="sd-detail">
                <a href="#/published" class="sd-back">Back to advisories</a>
                <div class="report-header">
                    <h1 class="sd-h1">${Components.escapeHtml(detail.zdi_id)}: ${Components.escapeHtml(detail.title)}</h1>
                    <a class="sd-link" href="${Components.escapeHtml(detail.source_url)}" target="_blank" rel="noopener">View on zerodayinitiative.com</a>
                </div>
                <dl class="sd-meta">${metaItems.join('')}</dl>
                <div class="markdown sd-prose">${this.md.render(this.detailMarkdown(detail))}</div>
                <hr>
                <div class="detail-files">
                    <a class="sd-btn-quiet" href="/data/advisories/${year}.json">${year}.json</a>
                </div>
            </div>
        `;
    },

    cveText(detail) {
        return (detail.cves || []).join(', ') || detail.cve;
    },

    detailMarkdown(detail) {
        // The title and the fields are shown above the text, so only the body goes here.
        const lines = [];
        if (detail.vulnerability_details) {
            lines.push('## Vulnerability details', '', detail.vulnerability_details, '');
        }
        if (detail.additional_details) {
            lines.push('## Additional details', '', detail.additional_details, '');
        }
        if ((detail.disclosure_timeline || []).length) {
            lines.push('## Disclosure timeline', '', ...detail.disclosure_timeline.map(item => `- ${item}`), '');
        }
        return lines.join('\n');
    },

    meta(label, value) {
        return `<div><dt>${Components.escapeHtml(label)}</dt><dd>${Components.escapeHtml(value || 'N/A')}</dd></div>`;
    },

    showStats() {
        const stats = this.stats || {};
        document.getElementById('app').innerHTML = `
            <h1 class="sd-h1">Stats</h1>
            <div class="stats-bar sd-stats">
                ${Components.statCard('Published', stats.total_published || this.published.length)}
                ${Components.statCard('Upcoming', stats.total_upcoming || this.upcoming.length)}
                ${Components.statCard('CVSS 7+ (all)', stats.high_cvss || 0)}
                ${Components.statCard('With CVE', stats.cve_coverage || 0)}
            </div>
            <div class="sd-charts">
                <section class="sd-chart"><h2 class="sd-chart-title">Published by year</h2><div class="sd-chart-body"><canvas id="yearsChart"></canvas></div></section>
                <section class="sd-chart"><h2 class="sd-chart-title">Top vendors</h2><div class="sd-chart-body"><canvas id="vendorsChart"></canvas></div></section>
                <section class="sd-chart"><h2 class="sd-chart-title">CVSS distribution</h2><div class="sd-chart-body"><canvas id="cvssChart"></canvas></div></section>
                <section class="sd-chart"><h2 class="sd-chart-title">Upcoming by vendor</h2><div class="sd-chart-body"><canvas id="upcomingChart"></canvas></div></section>
            </div>
        `;
        this.renderCharts();
    },

    renderCharts() {
        if (!window.Chart) return;
        const stats = this.stats || {};
        (this.charts || []).forEach(chart => chart.destroy());
        this.charts = [];

        // Colors come from the shared design tokens, so the charts follow the theme.
        const c = name => getComputedStyle(document.documentElement).getPropertyValue('--sd-' + name).trim();
        Chart.defaults.color = c('muted');
        Chart.defaults.borderColor = c('border');
        Chart.defaults.font.family = "'Geist', -apple-system, sans-serif";
        Chart.defaults.font.size = 11;
        Chart.defaults.maintainAspectRatio = false;
        Chart.defaults.plugins.legend.position = 'bottom';
        Chart.defaults.plugins.legend.labels.boxWidth = 10;
        Chart.defaults.plugins.legend.labels.boxHeight = 10;

        const bar = (id, entries, label, horizontal) => {
            const ctx = document.getElementById(id);
            if (!ctx || !entries.length) return;
            this.charts.push(new Chart(ctx, {
                type: 'bar',
                data: { labels: entries.map(e => e[0]), datasets: [{ label, data: entries.map(e => e[1]), backgroundColor: c('accent'), borderRadius: 4, borderSkipped: false }] },
                options: { responsive: true, indexAxis: horizontal ? 'y' : 'x', plugins: { legend: { display: false } } }
            }));
        };
        bar('yearsChart', Components.sortedEntries(stats.by_year), 'Advisories');
        bar('vendorsChart', Components.topEntries(stats.by_vendor, 12), 'Advisories', true);

        const count = records => {
            const out = {};
            records.forEach(r => { const k = r.vendor || 'Unknown'; out[k] = (out[k] || 0) + 1; });
            return out;
        };
        bar('upcomingChart', Components.topEntries(count(this.upcoming || []), 10), 'Upcoming', true);

        const bands = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
        (this.published || []).forEach(r => { bands[Components.cvssBand(r.cvss)] += 1; });
        const ctx = document.getElementById('cvssChart');
        if (ctx) {
            this.charts.push(new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['Critical', 'High', 'Medium', 'Low', 'No score'],
                    datasets: [{
                        data: [bands.critical, bands.high, bands.medium, bands.low, bands.unknown],
                        backgroundColor: [c('sev-critical'), c('sev-high'), c('sev-medium'), c('sev-low'), c('border-strong')],
                        borderColor: c('bg'), borderWidth: 2,
                    }]
                },
                options: { responsive: true },
            }));
        }
    }
};

// Chart.js reads its colors once, so redraw when the theme or mode changes.
document.addEventListener('sd:themechange', () => {
    if ((location.hash || '').startsWith('#/stats')) App.renderCharts();
});

document.addEventListener('DOMContentLoaded', () => App.init());
