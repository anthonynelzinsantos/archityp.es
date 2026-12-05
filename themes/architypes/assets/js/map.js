(function () {
    'use strict';

    const el = document.getElementById('map');
    const dataEl = document.getElementById('map-data');
    if (!el || !dataEl) return;

    const points = JSON.parse(dataEl.textContent || '[]');
    if (!points.length) return;

    const VENDOR = '/vendor/';
    const mode = el.dataset.mode || 'overview';
    const text = JSON.parse(el.dataset.text || '{}');
    const isPlace = mode === 'place';

    const EUROPE = { west: -25, south: 34, east: 45, north: 72 };
    const inEurope = (p) =>
        p.lng >= EUROPE.west && p.lng <= EUROPE.east && p.lat >= EUROPE.south && p.lat <= EUROPE.north;

    const shown = isPlace ? points : points.filter(inEurope);
    if (!shown.length) return;

    function loadLibrary() {
        return new Promise(function (resolve, reject) {
            if (window.maplibregl) return resolve();

            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = VENDOR + 'maplibre-gl.css';
            document.head.appendChild(link);

            const script = document.createElement('script');
            script.src = VENDOR + 'maplibre-gl.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    const cssVar = (name) => getComputedStyle(el).getPropertyValue(name).trim();

    let baseStyle = null;

    async function buildStyle() {
        if (!baseStyle) {
            baseStyle = await fetch(el.dataset.basemap).then((r) => r.json());
        }
        const style = JSON.parse(JSON.stringify(baseStyle));

        const colour = {
            land: cssVar('--map-land'),
            water: cssVar('--map-water'),
            line: cssVar('--map-line'),
            label: cssVar('--map-label'),
            halo: cssVar('--map-halo'),
        };

        const keep = new Set([
            'background', 'water', 'boundary_2', 'boundary_3',
            'label_country_1', 'label_country_2', 'label_country_3', 'label_city_capital',
            'label_city', 'label_town',
        ]);
        style.layers = style.layers.filter((layer) => keep.has(layer.id));

        style.layers.forEach(function (layer) {
            layer.paint = layer.paint || {};
            switch (layer.id) {
                case 'background':
                    layer.paint['background-color'] = colour.land;
                    break;
                case 'water':
                    layer.paint['fill-color'] = colour.water;
                    break;
                case 'boundary_2':
                    layer.paint['line-color'] = colour.line;
                    layer.paint['line-width'] = 1.1;
                    layer.paint['line-opacity'] = 1;
                    break;
                case 'boundary_3':
                    layer.paint['line-color'] = colour.line;
                    layer.paint['line-width'] = 0.5;
                    layer.paint['line-opacity'] = 0.45;
                    break;
                default:
                    layer.layout = layer.layout || {};
                    layer.layout['text-field'] = ['coalesce', ['get', 'name:fr'], ['get', 'name_en'], ['get', 'name']];
                    if (layer.id === 'label_city' || layer.id === 'label_town') layer.minzoom = 7;
                    layer.paint['text-color'] = colour.label;
                    layer.paint['text-halo-color'] = colour.halo;
                    layer.paint['text-halo-width'] = 1.2;
                    layer.paint['text-opacity'] = 0.9;
            }
        });

        const used = new Set(style.layers.map((layer) => layer.source).filter(Boolean));
        Object.keys(style.sources).forEach(function (name) {
            if (!used.has(name)) delete style.sources[name];
        });

        return style;
    }

    async function init() {
        await loadLibrary();
        const style = await buildStyle();

        const first = shown[0];
        const map = new maplibregl.Map({
            container: el,
            style: style,
            attributionControl: { compact: true },
            interactive: !isPlace,
            cooperativeGestures: !isPlace,
            minZoom: 2,
            maxZoom: 14,
            center: [first.lng, first.lat],
            zoom: parseFloat(el.dataset.zoom) || 5,
            locale: {
                'CooperativeGesturesHandler.WindowsHelpText': text.windows,
                'CooperativeGesturesHandler.MacHelpText': text.mac,
                'CooperativeGesturesHandler.MobileHelpText': text.mobile,
                'NavigationControl.ZoomIn': text.zoomIn,
                'NavigationControl.ZoomOut': text.zoomOut,
            },
        });

        if (!isPlace) {
            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        }

        if (!isPlace && shown.length > 1) {
            const bounds = new maplibregl.LngLatBounds();
            shown.forEach((p) => bounds.extend([p.lng, p.lat]));
            map.fitBounds(bounds, {
                padding: { top: 56, right: 56, bottom: 56, left: 56 },
                maxZoom: 6,
                animate: false,
            });
        }

        const pins = {};
        shown
            .slice()
            .sort((a, b) => b.count - a.count)
            .forEach(function (p, i) {
                const diameter = p.s ? Math.round(14 + (p.s - 1) * 19) : Math.min(64, Math.round(12 + 5 * Math.sqrt(p.count)));
                const pin = document.createElement(p.url ? 'a' : 'div');

                pin.className = 'pin';
                pin.style.setProperty('--d', diameter + 'px');
                pin.style.zIndex = String(200 - i);
                pin.dataset.label = p.title + ' · ' + p.count;
                if (p.url) {
                    pin.href = p.url;
                    pin.setAttribute(
                        'aria-label',
                        p.title + ', ' + p.count + ' ' + (p.count === 1 ? text.one : text.other)
                    );
                }
                const dot = document.createElement('span');
                dot.className = 'pin__dot';
                dot.setAttribute('aria-hidden', 'true');
                if (diameter >= 30) dot.textContent = p.count;
                pin.appendChild(dot);

                new maplibregl.Marker({ element: pin }).setLngLat([p.lng, p.lat]).addTo(map);
                pins[p.slug] = pin;
            });

        function highlight(slug, on) {
            if (pins[slug]) pins[slug].classList.toggle('is-active', on);
            document.querySelectorAll('[data-place="' + slug + '"]').forEach(function (a) {
                a.classList.toggle('is-active', on);
            });
        }
        document.querySelectorAll('[data-place]').forEach(function (a) {
            const slug = a.dataset.place;
            ['mouseenter', 'focus'].forEach((type) => a.addEventListener(type, () => highlight(slug, true)));
            ['mouseleave', 'blur'].forEach((type) => a.addEventListener(type, () => highlight(slug, false)));
        });
        Object.keys(pins).forEach(function (slug) {
            ['mouseenter', 'focus'].forEach((type) => pins[slug].addEventListener(type, () => highlight(slug, true)));
            ['mouseleave', 'blur'].forEach((type) => pins[slug].addEventListener(type, () => highlight(slug, false)));
        });

        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async function () {
            map.setStyle(await buildStyle());
        });

        new ResizeObserver(() => map.resize()).observe(el);
    }

    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(function (entries) {
            if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                init();
            }
        }, { rootMargin: '400px' });
        observer.observe(el);
    } else {
        init();
    }
})();
