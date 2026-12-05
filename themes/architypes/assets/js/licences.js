(function () {
    'use strict';

    const root = document.querySelector('[data-licences]');
    if (!root) return;

    const tabs = Array.from(root.querySelectorAll('[data-licence-tab]'));
    const panels = Array.from(root.querySelectorAll('[data-licence-panel]'));
    if (!tabs.length || tabs.length !== panels.length) return;

    const ids = panels.map(function (panel) { return panel.id; });

    function current() {
        const id = decodeURIComponent(location.hash.slice(1));
        return ids.indexOf(id) === -1 ? ids[0] : id;
    }

    function apply(id) {
        panels.forEach(function (panel) { panel.hidden = panel.id !== id; });
        tabs.forEach(function (tab) {
            if (decodeURIComponent(tab.hash.slice(1)) === id) tab.setAttribute('aria-current', 'true');
            else tab.removeAttribute('aria-current');
        });
    }

    root.addEventListener('click', function (e) {
        const tab = e.target.closest('[data-licence-tab]');
        if (!tab) return;
        e.preventDefault();
        history.replaceState(null, '', tab.hash);
        apply(decodeURIComponent(tab.hash.slice(1)));
    });

    window.addEventListener('hashchange', function () { apply(current()); });

    apply(current());
})();
