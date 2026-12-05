(function () {
    'use strict';

    const root = document.querySelector('[data-glyphs]');
    if (!root) return;

    const preview = root.querySelector('[data-glyph-preview]');
    const big = preview.querySelector('.glyphs__big');
    const code = preview.querySelector('.glyphs__code');
    const hint = root.querySelector('[data-glyph-hint]');
    const cells = [];
    let selected = null;

    function show(cell) {
        big.textContent = cell.dataset.char;
        code.textContent = cell.dataset.code;
    }

    function select(cell) {
        if (selected) selected.removeAttribute('aria-current');
        selected = cell;
        cell.setAttribute('aria-current', 'true');
        show(cell);
    }

    function focusCell(cell) {
        cells.forEach(function (c) { c.tabIndex = -1; });
        cell.tabIndex = 0;
        cell.focus();
        show(cell);
    }

    root.querySelectorAll('.glyph-chars').forEach(function (chars) {
        const list = document.createElement('ul');
        list.className = 'glyph-grid';
        Array.from(chars.textContent).forEach(function (char) {
            if (/\s/.test(char)) return;
            const point = char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
            const cell = document.createElement('button');
            const item = document.createElement('li');
            cell.type = 'button';
            cell.className = 'glyph';
            cell.tabIndex = -1;
            cell.textContent = char;
            cell.dataset.char = char;
            cell.dataset.code = 'U+' + point;
            cell.setAttribute('aria-label', char + ', U+' + point);
            item.appendChild(cell);
            list.appendChild(item);
            cells.push(cell);
        });
        chars.replaceWith(list);
    });

    if (!cells.length) return;

    root.addEventListener('click', function (e) {
        const cell = e.target.closest('.glyph');
        if (cell) select(cell);
    });
    root.addEventListener('pointerover', function (e) {
        const cell = e.target.closest('.glyph');
        if (cell && e.pointerType === 'mouse') show(cell);
    });
    root.addEventListener('pointerout', function (e) {
        if (e.pointerType === 'mouse' && e.target.closest('.glyph')) show(selected);
    });
    root.addEventListener('focusin', function (e) {
        const cell = e.target.closest('.glyph');
        if (cell) show(cell);
    });
    root.addEventListener('focusout', function (e) {
        if (e.target.closest('.glyph')) show(selected);
    });
    root.addEventListener('keydown', function (e) {
        const cell = e.target.closest('.glyph');
        if (!cell) return;
        const i = cells.indexOf(cell);
        const row = cell.parentElement.parentElement;
        const top = row.firstElementChild.offsetTop;
        const columns = Array.from(row.children).filter(function (item) { return item.offsetTop === top; }).length;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
        let next = null;
        if (step !== undefined) next = cells[Math.min(cells.length - 1, Math.max(0, i + step))];
        else if (e.key === 'Home') next = cells[0];
        else if (e.key === 'End') next = cells[cells.length - 1];
        if (!next) return;
        e.preventDefault();
        focusCell(next);
    });

    cells[0].tabIndex = 0;
    select(cells[0]);
    preview.hidden = false;
    hint.hidden = false;
})();
