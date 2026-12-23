// Build mailto links at runtime so addresses never appear in the markup
function setupEmailLinks(root) {
    root.querySelectorAll('a[data-email-user]').forEach(link => {
        link.href = 'mailto:' + link.dataset.emailUser + '@' + link.dataset.emailDomain;
    });
}

// "Updated" date in the hero bar: GitHub Pages sends the deploy time as Last-Modified,
// so the month follows each publish. The month in the markup is the fallback.
function showLastUpdated(el) {
    if (!el) return;
    const modified = new Date(document.lastModified);
    // Without the header, browsers report "now"; ignore that so the fallback stays
    if (isNaN(modified) || Date.now() - modified.getTime() < 60 * 1000) return;
    el.textContent = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(modified);
    el.dateTime = modified.toISOString().slice(0, 7);
}

// Fade elements in as they scroll into view
function setupReveal() {
    const items = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
        items.forEach(item => item.classList.add('is-visible'));
        return;
    }
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach(item => observer.observe(item));
}

// Border under the top bar once the page scrolls, and highlight the current section
function setupTopbar() {
    const bar = document.getElementById('topbar');
    if (!bar) return;
    const onScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    if (!('IntersectionObserver' in window)) return;
    const links = new Map();
    bar.querySelectorAll('.topbar__nav a[href^="#"]').forEach(link => {
        const section = document.querySelector(link.getAttribute('href'));
        if (section) links.set(section, link);
    });
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            const link = links.get(entry.target);
            if (entry.isIntersecting) {
                links.forEach(l => l.removeAttribute('aria-current'));
                link.setAttribute('aria-current', 'true');
            } else if (link.hasAttribute('aria-current')) {
                link.removeAttribute('aria-current');
            }
        });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((_, section) => observer.observe(section));
}

// Project screenshot carousels: arrow buttons (wrapping around) and a slide counter.
// Swiping and trackpad scrolling work natively through CSS scroll snapping.
function setupCarousels() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pad = n => String(n).padStart(2, '0');

    document.querySelectorAll('.carousel').forEach(carousel => {
        const track = carousel.querySelector('.carousel__track');
        const count = carousel.querySelector('.carousel__count');
        const total = track.children.length;
        const current = () => Math.round(track.scrollLeft / track.clientWidth);

        const goTo = index => {
            const target = (index + total) % total;
            track.scrollTo({ left: target * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
        };

        carousel.querySelectorAll('.carousel__btn').forEach(button => {
            button.addEventListener('click', () => goTo(current() + Number(button.dataset.dir)));
        });

        let frame;
        track.addEventListener('scroll', () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                count.textContent = pad(current() + 1) + ' / ' + pad(total);
            });
        }, { passive: true });
    });
}

// Education dropdowns: animate the height when a row opens or closes.
// Without JS (or with reduced motion) the native <details> toggle still works.
function setupAccordions() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timing = { duration: 380, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };

    document.querySelectorAll('details.acc').forEach(details => {
        const summary = details.querySelector('summary');
        const body = details.querySelector('.acc__body');
        const pad = getComputedStyle(body).paddingBottom;
        let animation = null;

        summary.addEventListener('click', event => {
            event.preventDefault();
            const from = details.open ? body.getBoundingClientRect().height : 0;
            const closing = details.open && !details.classList.contains('is-closing');
            if (animation) animation.cancel();

            if (closing) {
                details.classList.add('is-closing');
                animation = body.animate({ height: [from + 'px', '0px'], paddingBottom: [pad, '0px'], opacity: [1, 0] }, timing);
                animation.onfinish = () => {
                    details.open = false;
                    details.classList.remove('is-closing');
                    animation = null;
                };
            } else {
                details.classList.remove('is-closing');
                details.open = true;
                const to = body.getBoundingClientRect().height;
                animation = body.animate({
                    height: [from + 'px', to + 'px'],
                    paddingBottom: [from ? pad : '0px', pad],
                    opacity: [from ? 1 : 0, 1]
                }, timing);
                animation.onfinish = () => { animation = null; };
            }
        });
    });
}

// Experience "+ N more": slide the hidden bullets open and fade them in one by one
function setupMoreToggles() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const easing = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

    document.querySelectorAll('details.job__more').forEach(details => {
        const summary = details.querySelector('summary');
        const list = details.querySelector('.job__list');

        summary.addEventListener('click', event => {
            if (details.open) return;
            event.preventDefault();
            details.open = true;

            const height = list.getBoundingClientRect().height;
            list.style.overflow = 'hidden';
            list.animate({ height: ['0px', height + 'px'] }, { duration: 380, easing })
                .onfinish = () => { list.style.overflow = ''; };

            [...list.children].forEach((item, i) => {
                item.animate(
                    { opacity: [0, 1], transform: ['translateY(8px)', 'none'] },
                    { duration: 420, delay: 80 + i * 70, easing, fill: 'backwards' }
                );
            });
        });
    });
}

// Projects "Show more": reveal the older projects in place, and do it automatically
// when a link (e.g. the ls panel) points at one of them.
function setupProjectsMore() {
    const list = document.getElementById('projects-list');
    const more = list && list.querySelector('.cards__more');
    const less = list && list.querySelector('.cards__less');
    if (!more || !less) return;
    const firstExtra = list.querySelector('.card--extra');

    const setExpanded = expanded => {
        list.classList.toggle('is-expanded', expanded);
        more.setAttribute('aria-expanded', String(expanded));
        less.setAttribute('aria-expanded', String(expanded));
    };
    const hashTarget = () => {
        const target = location.hash && document.getElementById(location.hash.slice(1));
        return target && target.classList.contains('card--extra') ? target : null;
    };
    const reveal = () => {
        const target = hashTarget();
        if (target && !list.classList.contains('is-expanded')) {
            setExpanded(true);
            target.scrollIntoView();
        }
    };

    more.addEventListener('click', () => {
        setExpanded(true);
        if (firstExtra) firstExtra.querySelector('a, button, [tabindex]')?.focus({ preventScroll: true });
    });
    less.addEventListener('click', () => {
        setExpanded(false);
        more.focus({ preventScroll: true });
        more.scrollIntoView({ block: 'center' });
        // Drop a hash pointing at a now-hidden card, so the ls link can reopen it
        if (hashTarget()) history.replaceState(null, '', location.pathname + location.search);
    });
    window.addEventListener('hashchange', reveal);
    reveal();
}

// Terminal panel: type out "whoami" once the panel comes into view, then print the answer.
// Without JS or with reduced motion the full text is shown as written in the markup.
function setupShell() {
    const shell = document.querySelector('[data-shell]');
    if (!shell || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const cmd = shell.querySelector('[data-shell-cmd]');
    const text = cmd.textContent;
    const cursor = shell.querySelector('.cursor');
    const end = shell.querySelector('[data-shell-end]');

    shell.classList.add('is-typing');
    cmd.textContent = '';
    cmd.after(cursor);

    const type = () => {
        let i = 0;
        const step = () => {
            cmd.textContent = text.slice(0, ++i);
            if (i < text.length) {
                setTimeout(step, 70 + Math.random() * 60);
            } else {
                setTimeout(() => {
                    end.append(cursor);
                    shell.classList.remove('is-typing');
                }, 350);
            }
        };
        setTimeout(step, 600);
    };

    const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) {
            observer.disconnect();
            type();
        }
    }, { threshold: 0.6 });
    observer.observe(shell);
}

// Dialogs (thesis abstract): open from a button, close on the close button, Esc or a backdrop click
function setupDialogs() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    document.querySelectorAll('[data-dialog-open]').forEach(button => {
        const dialog = document.getElementById(button.dataset.dialogOpen);
        if (!dialog || typeof dialog.showModal !== 'function') {
            button.hidden = true;
            return;
        }

        const close = () => {
            if (!dialog.open || dialog.classList.contains('is-closing')) return;
            if (reduceMotion) {
                dialog.close();
                return;
            }
            dialog.classList.add('is-closing');
            dialog.addEventListener('animationend', () => {
                dialog.classList.remove('is-closing');
                dialog.close();
            }, { once: true });
        };

        button.addEventListener('click', () => {
            dialog.showModal();
            document.body.classList.add('has-modal');
            dialog.querySelector('.modal__body').scrollTop = 0;
        });
        dialog.addEventListener('close', () => {
            document.body.classList.remove('has-modal');
            button.focus();
        });
        dialog.addEventListener('cancel', event => {
            event.preventDefault();
            close();
        });
        dialog.addEventListener('click', event => {
            if (event.target === dialog) close();
        });
        dialog.querySelectorAll('[data-dialog-close]').forEach(el => el.addEventListener('click', close));
    });
}

// Project images: click (or Enter/Space) opens a larger view; cards with several
// screenshots can be stepped through with the arrows or the arrow keys.
// Images inside a link (the trailer slide) are left out: they go to their page.
function setupLightbox() {
    const dialog = document.getElementById('lightbox');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const img = dialog.querySelector('[data-lightbox-img]');
    const title = dialog.querySelector('[data-lightbox-title]');
    const count = dialog.querySelector('[data-lightbox-count]');
    const caption = dialog.querySelector('[data-lightbox-caption]');
    const pad = n => String(n).padStart(2, '0');
    let images = [];
    let index = 0;
    let opener = null;

    const zoomable = card => [...card.querySelectorAll('.card__media img')].filter(el => !el.closest('a'));

    const show = i => {
        index = (i + images.length) % images.length;
        const source = images[index];
        img.src = source.currentSrc || source.src;
        img.alt = source.alt;
        caption.textContent = source.alt;
        count.textContent = pad(index + 1) + ' / ' + pad(images.length);
    };

    const open = (card, source) => {
        images = zoomable(card);
        title.textContent = card.querySelector('.card__title')?.textContent || '';
        dialog.classList.toggle('is-single', images.length < 2);
        opener = source;
        show(images.indexOf(source));
        dialog.showModal();
        document.body.classList.add('has-modal');
    };

    const close = () => {
        if (!dialog.open || dialog.classList.contains('is-closing')) return;
        if (reduceMotion) {
            dialog.close();
            return;
        }
        dialog.classList.add('is-closing');
        dialog.addEventListener('animationend', () => {
            dialog.classList.remove('is-closing');
            dialog.close();
        }, { once: true });
    };

    document.querySelectorAll('.card').forEach(card => {
        zoomable(card).forEach(source => {
            source.tabIndex = 0;
            source.setAttribute('role', 'button');
            source.setAttribute('aria-label', 'View larger: ' + source.alt);
            source.addEventListener('click', () => open(card, source));
            source.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    open(card, source);
                }
            });
        });
    });

    dialog.querySelectorAll('[data-lightbox-dir]').forEach(button => {
        button.addEventListener('click', () => show(index + Number(button.dataset.lightboxDir)));
    });
    dialog.querySelector('[data-lightbox-close]').addEventListener('click', close);
    dialog.addEventListener('keydown', event => {
        if (images.length < 2) return;
        if (event.key === 'ArrowLeft') show(index - 1);
        if (event.key === 'ArrowRight') show(index + 1);
    });
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) close();
    });
    dialog.addEventListener('close', () => {
        document.body.classList.remove('has-modal');
        if (opener) opener.focus({ preventScroll: true });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    setupEmailLinks(document);
    setupCarousels();
    setupAccordions();
    setupMoreToggles();
    setupProjectsMore();
    setupShell();
    setupDialogs();
    setupLightbox();
    showLastUpdated(document.getElementById('updated'));
    setupReveal();
    setupTopbar();
});
