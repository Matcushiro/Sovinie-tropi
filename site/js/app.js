document.addEventListener('DOMContentLoaded', function () {
    const config = window.APP_CONFIG || {};
    const apiBase = (config.API_BASE_URL || '').replace(/\/$/, '');
    const slider = document.querySelector('.reviews-grid');
    const reviewModal = document.getElementById('review-modal');
    const reviewForm = document.getElementById('review-form');
    const reviewComment = reviewForm && reviewForm.querySelector('[name="comment"]');
    const reviewCommentCount = document.getElementById('review-comment-count');
    const reviewNotice = document.getElementById('review-form-notice');
    const ratingInput = reviewForm && reviewForm.querySelector('[name="rating"]');
    const ratingButtons = reviewForm ? Array.from(reviewForm.querySelectorAll('.review-form__star')) : [];
    const flightModal = document.getElementById('flight-modal');
    const flightForm = document.getElementById('flight-form');
    let previousFocus = null;

    function formatPhone(value) {
        if (!value.trim()) return '';
        let digits = value.replace(/\D/g, '');
        if (digits.startsWith('8')) digits = '7' + digits.slice(1);
        if (!digits.startsWith('7')) digits = '7' + digits;
        digits = digits.slice(0, 11);

        let result = '+7';
        if (digits.length > 1) result += ' (' + digits.slice(1, 4);
        if (digits.length >= 4) result += ') ' + digits.slice(4, 7);
        if (digits.length >= 7) result += '-' + digits.slice(7, 9);
        if (digits.length >= 9) result += '-' + digits.slice(9, 11);
        return result;
    }

    function getDemoReviews() {
        try { return JSON.parse(localStorage.getItem(config.REVIEWS_STORAGE_KEY) || '[]'); }
        catch (error) { return []; }
    }

    async function loadReviews() {
        if (apiBase) {
            const response = await fetch(apiBase + '/reviews');
            if (!response.ok) throw new Error('Не удалось загрузить отзывы с сервера.');
            const data = await response.json();
            return Array.isArray(data) ? data : (data.reviews || []);
        }
        // При открытии через file:// fetch(JSON) блокируется браузером.
        // Поэтому для локального запуска используем данные из js/data.js.
        let data = window.LOCAL_DEMO_DATA;
        if (!data) {
            const response = await fetch(config.REVIEWS_JSON_URL || 'data/reviews.json');
            if (!response.ok) throw new Error('Не удалось загрузить data/reviews.json.');
            data = await response.json();
        }
        return (data.reviews || []).concat(getDemoReviews());
    }

    const STAR_PATH = 'M27.8334 4.66669L35.0004 19.2734L51.0278 21.63L39.4306 32.9934L42.1675 49.0467L27.8334 41.4634L13.4992 49.0467L16.2361 32.9934L4.63892 21.63L20.6663 19.2734L27.8334 4.66669Z';

    function createStarIcon(filled, className) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 56 56');
        svg.setAttribute('class', className || '');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', STAR_PATH);
        path.setAttribute('fill', filled ? '#E27F13' : 'none');
        path.setAttribute('stroke', filled ? '#E27F13' : '#3B1012');
        path.setAttribute('stroke-width', filled ? '2' : '3');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(path);
        return svg;
    }

    function updateRatingPicker(value) {
        const rating = Math.max(0, Math.min(5, Number(value) || 0));
        if (ratingInput) ratingInput.value = String(rating);
        ratingButtons.forEach(button => {
            const selected = Number(button.dataset.rating) <= rating;
            button.replaceChildren(createStarIcon(selected, 'review-form__star-icon'));
            button.classList.toggle('is-selected', selected);
            button.setAttribute('aria-pressed', Number(button.dataset.rating) === rating ? 'true' : 'false');
        });
    }

    function renderReviews(reviews) {
        if (!slider) return;
        slider.replaceChildren();
        reviews.forEach(function (review) {
            const card = document.createElement('article');
            card.className = 'review-card';
            const logo = document.createElement('img');
            logo.src = 'review-logo.svg'; logo.alt = ''; logo.className = 'review-logo';
            const stars = document.createElement('div');
            stars.className = 'review-stars';
            const rating = Math.max(0, Math.min(5, Number(review.rating) || 0));
            stars.setAttribute('role', 'img');
            stars.setAttribute('aria-label', 'Оценка: ' + rating + ' из 5');
            for (let index = 1; index <= 5; index++) {
                stars.appendChild(createStarIcon(index <= rating, 'review-stars__star'));
            }
            const author = document.createElement('h3');
            author.className = 'review-author'; author.textContent = review.name || 'Гость';
            const comment = document.createElement('p');
            comment.className = 'review-text'; comment.textContent = review.comment || '';
            card.append(logo, stars, author, comment);
            slider.appendChild(card);
        });
        slider.scrollLeft = 0;
    }

    async function refreshReviews() {
        try { renderReviews(await loadReviews()); }
        catch (error) {
            console.error(error);
            if (slider) slider.innerHTML = '<p class="reviews-load-error">Не удалось загрузить отзывы. Попробуйте обновить страницу.</p>';
        }
    }

    async function loadContacts() {
        try {
            let contacts;
            if (apiBase) {
                const response = await fetch(apiBase + '/contacts');
                if (!response.ok) throw new Error('Ошибка загрузки контактов');
                contacts = await response.json();
            } else {
                // Данные из JS доступны даже при запуске страницы напрямую через file://.
                if (window.LOCAL_DEMO_DATA && window.LOCAL_DEMO_DATA.contacts) {
                    contacts = window.LOCAL_DEMO_DATA.contacts;
                } else {
                    const response = await fetch(config.CONTACTS_JSON_URL || 'data/contacts.json');
                    if (!response.ok) throw new Error('Ошибка загрузки data/contacts.json');
                    contacts = await response.json();
                }
            }
            const telegram = document.querySelector('.footer-contact.telegram span');
            const email = document.querySelector('.footer-contact.email span');
            const phone = document.querySelector('.footer-phone');
            if (telegram) telegram.textContent = contacts.telegram || '';
            if (email) email.textContent = contacts.email || '';
            if (phone) phone.textContent = contacts.phone || '';
        } catch (error) { console.error(error); }
    }

    function scrollReviews(direction) {
        if (!slider) return;
        const card = slider.querySelector('.review-card');
        if (!card) return;
        const gap = parseFloat(getComputedStyle(slider).columnGap) || 0;
        slider.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: 'smooth' });
    }
    const leftButton = document.querySelector('.reviews-arrow-left');
    const rightButton = document.querySelector('.reviews-arrow-right');
    if (leftButton) leftButton.addEventListener('click', () => scrollReviews(-1));
    if (rightButton) rightButton.addEventListener('click', () => scrollReviews(1));

    function openModal(modal, focusTarget) {
        if (!modal) return;
        previousFocus = document.activeElement;
        modal.classList.add('is-open'); modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        if (focusTarget) focusTarget.focus();
    }
    function closeModal(modal) {
        if (!modal || !modal.classList.contains('is-open')) return;
        modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true');
        if (!document.querySelector('.flight-modal.is-open, .review-modal.is-open')) document.body.classList.remove('modal-open');
        if (previousFocus) previousFocus.focus();
    }

    const openFlightButton = document.getElementById('open-flight-modal');
    const openReviewButton = document.getElementById('open-review-modal');
    if (openFlightButton && flightModal) {
        openFlightButton.addEventListener('click', () => openModal(flightModal, flightForm && flightForm.querySelector('input')));
        flightModal.querySelectorAll('[data-close-modal]').forEach(el => el.addEventListener('click', () => closeModal(flightModal)));
    }
    if (openReviewButton && reviewModal) {
        openReviewButton.addEventListener('click', () => openModal(reviewModal, reviewForm && reviewForm.querySelector('.review-form__name')));
        reviewModal.querySelectorAll('[data-close-review-modal]').forEach(el => el.addEventListener('click', () => closeModal(reviewModal)));
    }
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            if (reviewModal && reviewModal.classList.contains('is-open')) closeModal(reviewModal);
            else if (flightModal && flightModal.classList.contains('is-open')) closeModal(flightModal);
        }
    });

    function showFieldError(field, errorElement, message) {
        if (!field || !errorElement) return;
        errorElement.textContent = message;
        field.classList.toggle('has-error', Boolean(message));
        field.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    function clearFieldErrorOnInput(form, fields) {
        fields.forEach(item => {
            const field = form.querySelector(item.field);
            const error = form.querySelector(item.error);
            if (field && error) field.addEventListener('input', () => showFieldError(field, error, ''));
        });
    }

    if (flightForm) {
        const fields = [
            { field: '[name="name"]', error: '.flight-form__name-error', message: 'Укажите Ф.И.О.' },
            { field: '[name="phone"]', error: '.flight-form__phone-error', message: 'Укажите номер телефона.' },
            { field: '[name="email"]', error: '.flight-form__email-error', message: 'Введите корректный адрес электронной почты.' }
        ];
        const flightNotice = document.getElementById('flight-form-notice');
        const flightSubmit = flightForm.querySelector('.flight-form__submit');
        clearFieldErrorOnInput(flightForm, fields);

        const phoneInput = flightForm.querySelector('[name="phone"]');
        phoneInput.addEventListener('input', () => {
            phoneInput.value = formatPhone(phoneInput.value);
        });

        flightForm.addEventListener('submit', async function (event) {
            event.preventDefault(); let valid = true;
            fields.forEach(item => {
                const field = flightForm.querySelector(item.field);
                let message = field.value.trim() ? '' : item.message;
                if (!message && field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim())) message = 'Введите адрес в формате example@gmail.com.';
                showFieldError(field, flightForm.querySelector(item.error), message);
                if (message) valid = false;
            });
            if (!valid) return;

            const request = {
                name: flightForm.elements.name.value.trim(),
                phone: flightForm.elements.phone.value.trim(),
                email: flightForm.elements.email.value.trim()
            };
            if (flightNotice) flightNotice.textContent = '';
            if (flightSubmit) flightSubmit.disabled = true;
            try {
                const response = await fetch(apiBase + '/flight-requests', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(request)
                });
                if (!response.ok) throw new Error('Сервер отклонил заявку.');
                flightForm.reset();
                if (flightNotice) flightNotice.textContent = 'Спасибо! Заявка отправлена, мы скоро свяжемся с вами.';
            } catch (error) {
                console.error(error);
                if (flightNotice) flightNotice.textContent = 'Не удалось отправить заявку. Попробуйте позже.';
            } finally {
                if (flightSubmit) flightSubmit.disabled = false;
            }
        });
    }

    ratingButtons.forEach(button => {
        button.addEventListener('click', () => {
            updateRatingPicker(button.dataset.rating);
            const error = reviewForm.querySelector('.review-form__rating-error');
            if (error) error.textContent = '';
        });
    });
    updateRatingPicker(0);

    if (reviewComment && reviewCommentCount) reviewComment.addEventListener('input', () => reviewCommentCount.textContent = reviewComment.value.length);
    if (reviewForm) {
        const fields = [
            { field: '[name="name"]', error: '.review-form__name-error', message: 'Укажите Ф.И.О.' },
            { field: '[name="comment"]', error: '.review-form__comment-error', message: 'Напишите комментарий.' }
        ];
        clearFieldErrorOnInput(reviewForm, fields);
        reviewForm.addEventListener('submit', async function (event) {
            event.preventDefault(); let valid = true;
            fields.forEach(item => {
                const field = reviewForm.querySelector(item.field);
                const message = field.value.trim() ? '' : item.message;
                showFieldError(field, reviewForm.querySelector(item.error), message);
                if (message) valid = false;
            });
            const selectedRating = Number(ratingInput && ratingInput.value) || 0;
            const ratingError = reviewForm.querySelector('.review-form__rating-error');
            if (ratingError) ratingError.textContent = selectedRating ? '' : 'Поставьте оценку от 1 до 5 звёзд.';
            if (!selectedRating) valid = false;
            if (!valid) return;
            const review = {
                name: reviewForm.elements.name.value.trim(), rating: selectedRating,
                comment: reviewForm.elements.comment.value.trim().slice(0, 300),
                date: new Date().toISOString().slice(0, 10)
            };
            const submit = reviewForm.querySelector('.review-form__submit');
            if (submit) submit.disabled = true;
            try {
                if (apiBase) {
                    const response = await fetch(apiBase + '/reviews', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(review)
                    });
                    if (!response.ok) throw new Error('Сервер не смог сохранить отзыв.');
                } else {
                    const saved = getDemoReviews();
                    saved.unshift({ ...review, id: 'demo-' + Date.now() });
                    localStorage.setItem(config.REVIEWS_STORAGE_KEY, JSON.stringify(saved));
                }
                reviewForm.reset();
                updateRatingPicker(0);
                if (reviewCommentCount) reviewCommentCount.textContent = '0';
                if (reviewNotice) reviewNotice.textContent = apiBase
                    ? 'Спасибо! Ваш отзыв отправлен.'
                    : 'Спасибо! Отзыв добавлен в тестовом режиме на этом устройстве.';
                await refreshReviews();
            } catch (error) {
                console.error(error);
                if (reviewNotice) reviewNotice.textContent = 'Не удалось отправить отзыв. Попробуйте позже.';
            } finally { if (submit) submit.disabled = false; }
        });
    }

    refreshReviews();
    loadContacts();
});
