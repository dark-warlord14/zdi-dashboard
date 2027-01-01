const Components = {
    escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    },

    statCard(label, value) {
        return `<div class="stat-card sd-stat"><span class="stat-value sd-stat-value">${this.escapeHtml(value)}</span><span class="stat-label sd-stat-label">${this.escapeHtml(label)}</span></div>`;
    },

    cvssBand(score) {
        // Number(null) and Number('') are 0, so unscored records must be caught first.
        if (score === null || score === undefined || score === '') return 'unknown';
        const value = Number(score);
        if (Number.isNaN(value)) return 'unknown';
        if (value >= 9) return 'critical';
        if (value >= 7) return 'high';
        if (value >= 4) return 'medium';
        return 'low';
    },

    // Numeric-aware compare, so ZDI-26-999 sorts below ZDI-26-1285.
    compareValues(a, b) {
        if (typeof a === 'number' && typeof b === 'number') return a - b;
        return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
    },

    // Largest counts first. The stats file is written with sorted keys,
    // so taking the first N entries would give the first N alphabetically.
    topEntries(data, limit) {
        return Object.entries(data || {})
            .sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0])))
            .slice(0, limit);
    },

    sortedEntries(data) {
        return Object.entries(data || {}).sort((x, y) => String(x[0]).localeCompare(String(y[0]), undefined, { numeric: true }));
    },

    cvssBadge(score) {
        if (score === null || score === undefined || score === '') return '<span class="sd-badge" data-tone="plain">N/A</span>';
        const band = this.cvssBand(score);
        return `<span class="sd-badge" data-tone="${band}">${this.escapeHtml(score)} ${band.charAt(0).toUpperCase() + band.slice(1)}</span>`;
    },

    formatDate(value) {
        return value || 'N/A';
    },

    // Same page buttons as the Chromium VRP archive: Prev, "Page 2 of 9", Next.
    pagination(current, total, onClick) {
        const wrap = document.createElement('div');
        wrap.className = 'sd-pager';
        const button = (text, page, disabled) => {
            const el = document.createElement('button');
            el.className = 'sd-btn-quiet';
            el.textContent = text;
            el.disabled = disabled;
            el.onclick = () => onClick(page);
            return el;
        };
        const info = document.createElement('span');
        info.className = 'sd-pager-info';
        info.textContent = `Page ${current} of ${total}`;
        wrap.append(button('Prev', current - 1, current <= 1), info, button('Next', current + 1, current >= total));
        return wrap;
    }
};
