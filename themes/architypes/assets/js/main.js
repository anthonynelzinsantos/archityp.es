document.addEventListener('DOMContentLoaded', function () {
    const WALL_URL = '/tous/';
    const directPost = window.__openPopover || null;

    (function () {
        const bar = document.querySelector('[data-wall-bar]');
        const grid = document.querySelector('[data-wall-grid]');
        if (!bar || !grid) return;

        const kind = bar.dataset.kind;
        const placeSelect = bar.querySelector('select[data-facet="de"]');

        if (placeSelect && kind !== 'en') {
            placeSelect.addEventListener('change', function () {
                location.href = placeSelect.value;
            });
            window.addEventListener('pageshow', function () {
                const initial = Array.from(placeSelect.options).findIndex(function (o) { return o.defaultSelected; });
                placeSelect.selectedIndex = Math.max(0, initial);
            });
        }

        if (kind === 'all') return;

        const posts = Array.from(grid.querySelectorAll('.post'));
        const out = bar.querySelector('[data-wall-count]');
        const label = bar.querySelector('[data-wall-label]');
        const chips = Array.from(bar.querySelectorAll('button[data-facet="en"]'));
        const state = { de: '', en: '' };

        const has = (el, key, value) => (el.dataset[key] || '').split(' ').includes(value);

        function apply() {
            let n = 0;
            posts.forEach(function (post) {
                const ok = (!state.de || has(post, 'de', state.de))
                    && (!state.en || has(post, 'en', state.en));
                post.hidden = !ok;
                if (ok) n++;
            });

            out.textContent = n;
            label.textContent = n === 1 ? bar.dataset.singular : bar.dataset.plural;
            chips.forEach(function (chip) {
                chip.setAttribute('aria-pressed', String((chip.dataset.value || '') === state.en));
            });

            const params = new URLSearchParams();
            if (state.de) params.set('de', state.de);
            if (state.en) params.set('en', state.en);
            const query = params.toString();
            history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
        }

        if (kind === 'en' && placeSelect) {
            placeSelect.addEventListener('change', function () {
                state.de = placeSelect.value;
                apply();
            });
        }

        chips.forEach(function (chip) {
            chip.addEventListener('click', function () {
                const value = chip.dataset.value || '';
                state.en = state.en === value ? '' : value;
                apply();
            });
        });

        const params = new URLSearchParams(location.search);
        if (kind === 'de' && chips.some((c) => c.dataset.value === params.get('en'))) {
            state.en = params.get('en');
        }
        if (kind === 'en' && placeSelect) {
            const wanted = params.get('de');
            if (wanted && Array.from(placeSelect.options).some((o) => o.value === wanted)) state.de = wanted;
            placeSelect.value = state.de;
        }

        apply();
    })();

    (function () {
        const scroller = document.querySelector('[data-marquee]');
        if (!scroller) return;

        const track = scroller.querySelector('.marquee__track');
        const toggle = document.querySelector('.marquee__toggle');
        const viewer = document.querySelector('.article-popover');
        const originals = Array.from(track.children);
        if (originals.length < 2) return;

        const copy = function (node) {
            const clone = node.cloneNode(true);
            clone.setAttribute('data-clone', '');
            clone.setAttribute('aria-hidden', 'true');
            clone.querySelectorAll('a').forEach(function (a) { a.tabIndex = -1; });
            return clone;
        };
        track.prepend(...originals.map(copy));
        track.append(...originals.map(copy));

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        const SPEED = 24;
        const IDLE = 2500;

        let start = 0;
        let span = 0;
        let pos = 0;
        let last = null;
        let paused = reduced.matches;
        let hovering = false;
        let holding = false;
        let visible = true;
        let resumeAt = 0;

        function measure() {
            start = originals[0].offsetLeft;
            span = track.children[originals.length * 2].offsetLeft - start;
        }

        function wrap() {
            if (pos >= start + span) pos -= span;
            else if (pos < start) pos += span;
            else return false;
            return true;
        }

        function render() {
            const whole = Math.floor(pos);
            if (scroller.scrollLeft !== whole) scroller.scrollLeft = whole;
            track.style.transform = 'translate3d(' + (whole - pos) + 'px, 0, 0)';
        }

        function syncToggle() {
            if (!toggle) return;
            toggle.setAttribute('aria-pressed', String(paused));
            toggle.setAttribute('aria-label', paused ? toggle.dataset.resume : toggle.dataset.pause);
        }

        function tick(now) {
            if (last !== null && visible && !paused && !hovering && !holding && !viewer.open && now >= resumeAt) {
                pos += SPEED * Math.min(now - last, 100) / 1000;
                wrap();
                render();
            }
            last = now;
            requestAnimationFrame(tick);
        }

        const hold = function () { holding = true; };
        const release = function () {
            holding = false;
            hovering = false;
            resumeAt = performance.now() + IDLE;
        };

        scroller.addEventListener('scroll', function () {
            if (Math.abs(scroller.scrollLeft - pos) <= 2) return;
            pos = scroller.scrollLeft;
            track.style.transform = '';
            if (wrap()) render();
            resumeAt = performance.now() + IDLE;
        }, { passive: true });
        scroller.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hovering = true; });
        scroller.addEventListener('pointerleave', function () { hovering = false; });
        scroller.addEventListener('touchstart', hold, { passive: true });
        scroller.addEventListener('touchend', release, { passive: true });
        scroller.addEventListener('touchcancel', release, { passive: true });
        scroller.addEventListener('focusin', function (e) { if (e.target.matches(':focus-visible')) hold(); });
        scroller.addEventListener('keydown', hold);
        scroller.addEventListener('focusout', release);
        viewer.addEventListener('close', release);

        if (toggle) {
            toggle.addEventListener('click', function () {
                paused = !paused;
                syncToggle();
            });
        }

        reduced.addEventListener('change', function () {
            paused = reduced.matches;
            syncToggle();
        });

        new IntersectionObserver(function (entries) {
            visible = entries[entries.length - 1].isIntersecting;
        }).observe(scroller);

        new ResizeObserver(function () {
            measure();
            pos = Math.min(Math.max(pos, start), start + span - 1);
            render();
        }).observe(scroller);

        measure();
        pos = start;
        render();
        syncToggle();
        requestAnimationFrame(tick);
    })();

    (function () {
        const strips = document.querySelectorAll('.family__strip');
        if (!strips.length) return;

        function update(strip) {
            const rest = strip.scrollWidth - strip.clientWidth - strip.scrollLeft;
            strip.style.setProperty('--rest', Math.max(0, rest) + 'px');
        }

        const observer = new ResizeObserver((entries) => entries.forEach((entry) => update(entry.target)));
        strips.forEach((strip) => {
            strip.addEventListener('scroll', () => update(strip), { passive: true });
            observer.observe(strip);
        });
    })();

    // Popover
    (function () {
        const dialog = document.querySelector('.article-popover');
        const inner = dialog.querySelector('.article-popover__inner');
        const content = dialog.querySelector('.article-popover__content');
        const closeBtn = dialog.querySelector('.article-popover__close');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const articles = new Map();
        let currentIndex = -1;
        let isAnimating = false;

        let returnUrl = directPost ? WALL_URL : null;
        let returnTitle = directPost ? directPost.wallTitle : null;

        let scope = document.querySelector('.site-main');

        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

        function getLinks() {
            return Array.from(scope.querySelectorAll('.post-link')).filter(function (link) {
                const post = link.closest('.post');
                return !(post && (post.hidden || post.hasAttribute('data-clone')));
            });
        }

        function getOrigin(el) {
            const rect = el.getBoundingClientRect();
            const x = ((rect.left + rect.width / 2) / window.innerWidth) * 100;
            const y = ((rect.top + rect.height / 2) / window.innerHeight) * 100;
            return `${x}% ${y}%`;
        }

        function parse(text) {
            return new DOMParser().parseFromString(text, 'text/html');
        }

        function extractArticleContent(doc, copy = true) {
            const fragment = document.createDocumentFragment();
            const articleImg = doc.querySelector('article figure');
            const body = doc.querySelector('article > div');

            if (articleImg) fragment.appendChild(copy ? articleImg.cloneNode(true) : articleImg);
            if (body) fragment.appendChild(copy ? body.cloneNode(true) : body);

            return fragment;
        }

        function fetchArticle(url) {
            if (!articles.has(url)) {
                articles.set(url, fetch(url)
                    .then((response) => response.text())
                    .then(function (text) {
                        const doc = parse(text);
                        return { doc, title: doc.querySelector('title')?.textContent || '' };
                    })
                    .catch(function (error) {
                        articles.delete(url);
                        throw error;
                    }));
            }
            return articles.get(url);
        }

        async function getArticle(url) {
            const { doc, title } = await fetchArticle(url);
            return { fragment: extractArticleContent(doc), title };
        }

        function preload(index) {
            const links = getLinks();
            if (links.length < 2) return;
            const link = links[(index + links.length) % links.length];
            fetchArticle(link.href).then(function ({ doc }) {
                const original = doc.querySelector('article figure img');
                if (!original) return;
                const picture = document.createElement('picture');
                original.closest('picture')?.querySelectorAll('source').forEach(function (s) {
                    const copy = document.createElement('source');
                    for (const attr of s.attributes) copy.setAttribute(attr.name, attr.value);
                    picture.append(copy);
                });
                const image = new Image();
                picture.append(image);
                image.sizes = original.getAttribute('sizes') || '';
                image.srcset = original.getAttribute('srcset') || '';
                image.src = original.getAttribute('src');
            }).catch(function () {});
        }

        function preloadNeighbours() {
            preload(currentIndex + 1);
            preload(currentIndex - 1);
        }

        function ready(img) {
            if (!img || img.complete) return Promise.resolve();
            return Promise.race([img.decode().catch(function () {}), wait(1200)]);
        }

        const zoom = (function () {
            const MAX = 4;
            const TAP = 2.5;
            const state = { s: 1, x: 0, y: 0 };
            const pointers = new Map();
            let gesture = null;

            const frame = () => content.querySelector('[data-photo]');
            const image = () => content.querySelector('[data-photo] img');
            const active = () => state.s > 1.001;

            function relative(clientX, clientY) {
                const rect = frame().getBoundingClientRect();
                return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
            }

            function render(tween) {
                const f = frame();
                const img = image();
                if (!f || !img) return;

                const mx = Math.max(0, (img.offsetWidth * state.s - f.clientWidth) / 2);
                const my = Math.max(0, (img.offsetHeight * state.s - f.clientHeight) / 2);
                state.x = Math.min(mx, Math.max(-mx, state.x));
                state.y = Math.min(my, Math.max(-my, state.y));

                f.classList.toggle('is-tweening', !!tween);
                f.classList.toggle('is-zoomed', active());
                img.style.transform = active() ? `translate(${state.x}px, ${state.y}px) scale(${state.s})` : '';
                if (active() && img.sizes !== '300vw') {
                    img.sizes = '300vw';
                    img.closest('picture')?.querySelectorAll('source').forEach(function (s) { s.sizes = '300vw'; });
                }
            }

            function zoomAt(target, px, py, tween) {
                const next = Math.min(MAX, Math.max(1, target));
                const k = next / state.s;
                state.x = px - (px - state.x) * k;
                state.y = py - (py - state.y) * k;
                state.s = next;
                if (next === 1) {
                    state.x = 0;
                    state.y = 0;
                }
                render(tween);
            }

            function reset(tween) {
                state.s = 1;
                state.x = 0;
                state.y = 0;
                pointers.clear();
                gesture = null;
                render(tween);
            }

            function follow(clientX, clientY) {
                const f = frame();
                const img = image();
                if (!f || !img) return;

                const rect = f.getBoundingClientRect();
                const mx = Math.max(0, (img.offsetWidth * state.s - rect.width) / 2);
                const my = Math.max(0, (img.offsetHeight * state.s - rect.height) / 2);
                const nx = Math.max(-1, Math.min(1, (clientX - rect.left - rect.width / 2) / (rect.width / 2)));
                const ny = Math.max(-1, Math.min(1, (clientY - rect.top - rect.height / 2) / (rect.height / 2)));
                state.x = -nx * mx;
                state.y = -ny * my;
            }

            function zoomFromPointer(e) {
                if (e.pointerType === 'touch') {
                    const point = relative(e.clientX, e.clientY);
                    zoomAt(TAP, point.x, point.y, true);
                } else {
                    state.s = TAP;
                    follow(e.clientX, e.clientY);
                    render(true);
                }
            }

            content.addEventListener('dragstart', function (e) {
                if (e.target.closest('[data-photo]')) e.preventDefault();
            });

            content.addEventListener('pointerdown', function (e) {
                const f = e.target.closest('[data-photo]');
                if (!f || e.target.closest('figcaption')) return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;

                pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                try { f.setPointerCapture(e.pointerId); } catch (error) {}

                if (!gesture) gesture = { x: e.clientX, y: e.clientY, time: Date.now(), moved: false };
                if (pointers.size === 2) {
                    const [a, b] = Array.from(pointers.values());
                    gesture.dist = Math.hypot(a.x - b.x, a.y - b.y);
                    gesture.mid = relative((a.x + b.x) / 2, (a.y + b.y) / 2);
                    gesture.moved = true;
                }
            });

            content.addEventListener('pointermove', function (e) {
                if (e.pointerType !== 'touch') {
                    if (active() && e.target.closest('[data-photo]')) {
                        follow(e.clientX, e.clientY);
                        render();
                    }
                    return;
                }

                const previous = pointers.get(e.pointerId);
                if (!previous || !gesture) return;
                pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

                if (pointers.size === 2) {
                    const [a, b] = Array.from(pointers.values());
                    const dist = Math.hypot(a.x - b.x, a.y - b.y);
                    const mid = relative((a.x + b.x) / 2, (a.y + b.y) / 2);
                    if (gesture.dist) {
                        zoomAt(state.s * (dist / gesture.dist), mid.x, mid.y);
                        state.x += mid.x - gesture.mid.x;
                        state.y += mid.y - gesture.mid.y;
                        render();
                    }
                    gesture.dist = dist;
                    gesture.mid = mid;
                    return;
                }

                if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 6) gesture.moved = true;
                if (active() && gesture.moved) {
                    state.x += e.clientX - previous.x;
                    state.y += e.clientY - previous.y;
                    render();
                }
            });

            function release(e) {
                if (!pointers.has(e.pointerId)) return;
                pointers.delete(e.pointerId);
                if (pointers.size > 0 || !gesture) return;

                const tap = e.type === 'pointerup' && !gesture.moved && Date.now() - gesture.time < 500;
                gesture = null;
                if (!tap || !frame()) return;
                if (active()) zoomAt(1, 0, 0, true);
                else zoomFromPointer(e);
            }
            content.addEventListener('pointerup', release);
            content.addEventListener('pointercancel', release);

            content.addEventListener('wheel', function (e) {
                if (!e.ctrlKey || !e.target.closest('[data-photo]')) return;
                e.preventDefault();
                const next = Math.min(MAX, Math.max(1, state.s * Math.exp(-e.deltaY * 0.01)));
                if (next <= 1.001) {
                    zoomAt(1, 0, 0);
                } else if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
                    state.s = next;
                    follow(e.clientX, e.clientY);
                    render();
                } else {
                    const point = relative(e.clientX, e.clientY);
                    zoomAt(next, point.x, point.y);
                }
            }, { passive: false });

            window.addEventListener('resize', function () {
                if (active()) render();
            });

            return { active, reset };
        })();

        function fit() {
            const figure = content.querySelector('figure[data-ratio]');
            inner.style.setProperty('--ratio', figure ? figure.dataset.ratio : '1.5');
        }

        function resetInner() {
            inner.style.transition = '';
            inner.style.transform = '';
            inner.style.setProperty('--x', '0px');
            inner.style.setProperty('--y', '0px');
            dialog.style.removeProperty('--fade');
        }

        const canTransition = () => typeof document.startViewTransition === 'function' && !reducedMotion.matches;

        function visible(el) {
            const rect = el.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
        }

        function thumbFor(href) {
            const candidates = Array.from(scope.querySelectorAll('.post-link')).filter(function (link) {
                const post = link.closest('.post');
                return link.href === href && !(post && post.hidden);
            });
            const inStrip = candidates.find(function (link) { return link.closest('.family__strip'); });
            if (inStrip) {
                const tile = inStrip.getBoundingClientRect();
                const strip = inStrip.closest('.family__strip').getBoundingClientRect();
                const fade = parseFloat(getComputedStyle(document.documentElement).fontSize) * 5;
                if (tile.left < strip.left || tile.right > strip.right - fade) {
                    inStrip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
                } else {
                    inStrip.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
                }
                return visible(inStrip) ? inStrip : null;
            }
            const shown = candidates.find(visible);
            if (shown) return shown;
            const first = candidates[0];
            if (first && !first.closest('.marquee')) {
                first.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                if (visible(first)) return first;
            }
            return null;
        }

        async function openPopover(urlToOpen, originEl, fromDOM = false) {
            if (returnUrl === null) {
                returnUrl = location.pathname + location.search;
                returnTitle = document.title;
            }

            let fragment, title;
            if (fromDOM) {
                fragment = extractArticleContent(document, false);
                title = document.title;
            } else {
                ({ fragment, title } = await getArticle(urlToOpen));
            }

            const thumb = !fromDOM && canTransition() ? originEl.closest('.post-link') : null;

            async function show() {
                content.replaceChildren(fragment);
                fit();
                document.title = title;
                zoom.reset(false);

                if (thumb) {
                    inner.style.transition = 'none';
                    inner.style.viewTransitionName = 'viewer';
                } else {
                    inner.style.transformOrigin = getOrigin(originEl);
                    inner.style.transition = 'transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1)';
                }
                inner.style.setProperty('--x', '0px');

                history.replaceState({ popover: true, index: currentIndex }, '', urlToOpen);
                dialog.showModal();
                document.body.style.overflow = 'hidden';

                if (thumb) await ready(content.querySelector('[data-photo] img'));
            }

            if (thumb) {
                thumb.style.viewTransitionName = 'viewer';
                const transition = document.startViewTransition(function () {
                    thumb.style.viewTransitionName = '';
                    return show();
                });
                transition.finished.finally(function () {
                    thumb.style.viewTransitionName = '';
                    inner.style.viewTransitionName = '';
                });
                await transition.updateCallbackDone.catch(function () {});
            } else {
                await show();
            }
            preloadNeighbours();
        }

        function setX(value, tween) {
            inner.style.transition = tween ? 'transform 250ms ease' : 'none';
            inner.style.setProperty('--x', value);
        }

        async function navigateTo(newIndex, direction) {
            if (isAnimating) return;
            isAnimating = true;

            try {
                const url = getLinks()[newIndex].href;
                const outX = direction === 'next' ? '-100vw' : '100vw';
                const inX = direction === 'next' ? '100vw' : '-100vw';
                const duration = reducedMotion.matches ? 0 : 280;

                setX(outX, true);
                const [next] = await Promise.all([getArticle(url), wait(duration)]);

                content.replaceChildren(next.fragment);
                fit();
                document.title = next.title;
                currentIndex = newIndex;
                history.replaceState({ popover: true, index: currentIndex }, '', url);
                zoom.reset(false);
                await ready(content.querySelector('[data-photo] img'));

                setX(inX, false);
                void inner.offsetWidth;
                setX('0px', true);
                preloadNeighbours();
                await wait(duration);
            } catch (error) {
                setX('0px', true);
            } finally {
                isAnimating = false;
            }
        }

        function navigate(direction) {
            const total = getLinks().length;
            if (total < 2) return;
            const newIndex = direction === 'next'
                ? (currentIndex + 1) % total
                : (currentIndex - 1 + total) % total;
            navigateTo(newIndex, direction);
        }

        function restorePage() {
            document.body.style.overflow = '';
            content.replaceChildren();
            zoom.reset(false);
            resetInner();
            if (returnTitle) document.title = returnTitle;
            history.replaceState(null, '', returnUrl || WALL_URL);
            returnUrl = null;
            returnTitle = null;
        }

        function closePopover(animate = true) {
            if (!dialog.open) return;
            zoom.reset(false);

            const current = getLinks()[currentIndex];
            const thumb = animate && current && canTransition() ? thumbFor(current.href) : null;
            if (!thumb) {
                dialog.close();
                return;
            }

            inner.style.viewTransitionName = 'viewer';
            const transition = document.startViewTransition(function () {
                inner.style.viewTransitionName = '';
                thumb.style.viewTransitionName = 'viewer';
                dialog.close();
            });
            transition.finished.finally(function () {
                thumb.style.viewTransitionName = '';
            });
        }

        dialog.addEventListener('cancel', function (e) {
            e.preventDefault();
            if (zoom.active()) zoom.reset(true);
            else closePopover();
        });

        // Ouverture des articles
        document.querySelector('.site-main').addEventListener('click', function (e) {
            const link = e.target.closest('.post-link');
            if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            scope = link.closest('[data-gallery]') || document.querySelector('.site-main');
            const links = getLinks();
            currentIndex = links.indexOf(link);
            if (currentIndex < 0) currentIndex = links.findIndex(function (l) { return l.href === link.href; });
            const img = link.querySelector('img') || link;
            openPopover(link.href, img);
        });

        // Navigation clavier
        window.addEventListener('keydown', function (e) {
            if (!dialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'ArrowRight' || e.key === 'k') navigate('next');
            if (e.key === 'ArrowLeft' || e.key === 'j') navigate('prev');
        });

        // Swipe sur mobile
        let touch = null;

        function settle() {
            inner.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
            inner.style.setProperty('--y', '0px');
            dialog.style.removeProperty('--fade');
        }

        function scrolledToTop() {
            const sheet = content.querySelector('.content');
            return inner.scrollTop <= 0 && (!sheet || sheet.scrollTop <= 0);
        }

        inner.addEventListener('touchstart', function (e) {
            if (e.touches.length !== 1 || zoom.active()) {
                touch = null;
                return;
            }
            touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, drag: false };
        }, { passive: true });

        inner.addEventListener('touchmove', function (e) {
            if (!touch) return;
            if (e.touches.length !== 1 || zoom.active()) {
                if (touch.drag) settle();
                touch = null;
                return;
            }
            const dx = e.touches[0].clientX - touch.x;
            const dy = e.touches[0].clientY - touch.y;
            if (!touch.drag) {
                if (dy > 12 && dy > Math.abs(dx) * 1.5 && scrolledToTop()) touch.drag = true;
                else return;
            }
            e.preventDefault();
            inner.style.transition = 'none';
            inner.style.setProperty('--y', Math.max(0, dy) + 'px');
            dialog.style.setProperty('--fade', String(Math.max(0.2, 1 - dy / 500)));
        }, { passive: false });

        inner.addEventListener('touchend', function (e) {
            if (!touch) return;
            const dx = e.changedTouches[0].clientX - touch.x;
            const dy = e.changedTouches[0].clientY - touch.y;
            const dragged = touch.drag;
            touch = null;

            if (dragged) {
                if (dy > 110) {
                    inner.style.transition = 'transform 200ms ease-in';
                    inner.style.setProperty('--y', '100dvh');
                    wait(reducedMotion.matches ? 0 : 200).then(function () { closePopover(false); });
                } else {
                    settle();
                }
                return;
            }

            if (Math.abs(dy) > Math.abs(dx)) return;
            if (Math.abs(dx) < 50) return;

            navigate(dx < 0 ? 'next' : 'prev');
        }, { passive: true });

        inner.addEventListener('touchcancel', function () {
            if (touch && touch.drag) settle();
            touch = null;
        }, { passive: true });

        closeBtn.addEventListener('click', closePopover);

        dialog.addEventListener('click', function (e) {
            if (e.target === dialog) closePopover();
        });

        window.addEventListener('popstate', closePopover);

        dialog.addEventListener('close', restorePage);

        // Ouverture automatique si on arrive directement sur une URL d'article
        if (directPost) {
            fetch(WALL_URL)
                .then(r => r.text())
                .then(function (text) {
                    const wall = parse(text).querySelector('[data-wall-grid]');
                    if (wall) {
                        document.querySelector('.site-main').appendChild(wall);
                        scope = wall;
                    }
                    currentIndex = getLinks().findIndex(
                        (link) => new URL(link.href).pathname === directPost.url
                    );
                    openPopover(directPost.url, closeBtn, true);
                });
        }
    })();
});
