/**
 * Elementary FSE Carousel — Zero-Dependency Accessible Lightbox Controller (v2.1.0).
 * Loaded conditionally only on pages containing a Gallery block with Enable Lightbox turned on.
 */

let overlayEl = null;
let imgEl = null;
let counterEl = null;
let prevBtn = null;
let nextBtn = null;
let closeBtn = null;
let stageEl = null;

let activeItems = [];
let activeIndex = 0;
let showCounter = true;
let lastFocusedTrigger = null;
let pointerStartX = null;
let pointerStartY = null;

/**
 * Preloads adjacent full-resolution images for instant next/prev transitions.
 *
 * @param {number} index Current active index.
 */
function preloadNeighbors( index ) {
	if ( activeItems.length <= 1 ) {
		return;
	}
	const prevIdx = ( index - 1 + activeItems.length ) % activeItems.length;
	const nextIdx = ( index + 1 ) % activeItems.length;

	[ prevIdx, nextIdx ].forEach( ( idx ) => {
		const src = activeItems[ idx ]?.src;
		if ( src ) {
			const preloader = new window.Image();
			preloader.src = src;
		}
	} );
}

/**
 * Renders the currently active image and updates navigation / counter state.
 */
function renderCurrentSlide() {
	if ( ! overlayEl || activeItems.length === 0 ) {
		return;
	}

	const item = activeItems[ activeIndex ];
	if ( ! item ) {
		return;
	}

	imgEl.classList.add( 'is-loading' );
	imgEl.alt = item.alt || '';
	imgEl.src = item.src;

	const hasMultiple = activeItems.length > 1;
	prevBtn.hidden = ! hasMultiple;
	nextBtn.hidden = ! hasMultiple;

	if ( showCounter && hasMultiple ) {
		counterEl.textContent = `${ activeIndex + 1 } / ${ activeItems.length }`;
		counterEl.hidden = false;
	} else {
		counterEl.textContent = '';
		counterEl.hidden = true;
	}

	preloadNeighbors( activeIndex );
}

/**
 * Moves to a relative slide offset (-1 for previous, +1 for next).
 *
 * @param {number} delta Step offset.
 */
function stepSlide( delta ) {
	if ( activeItems.length <= 1 ) {
		return;
	}
	activeIndex =
		( activeIndex + delta + activeItems.length ) % activeItems.length;
	renderCurrentSlide();
}

/**
 * Closes the lightbox modal and restores scroll and keyboard focus.
 */
function closeLightbox() {
	if ( ! overlayEl || overlayEl.hidden ) {
		return;
	}

	overlayEl.classList.remove( 'is-open' );
	overlayEl.hidden = true;
	document.documentElement.classList.remove( 'efc-lightbox-scroll-lock' );
	document.removeEventListener( 'keydown', handleKeyDown );

	imgEl.removeAttribute( 'src' );
	activeItems = [];

	if (
		lastFocusedTrigger &&
		typeof lastFocusedTrigger.focus === 'function'
	) {
		lastFocusedTrigger.focus();
	}
	lastFocusedTrigger = null;
}

/**
 * Handles keyboard navigation (Escape, ArrowLeft, ArrowRight, Tab focus trap).
 *
 * @param {KeyboardEvent} event Keyboard event.
 */
function handleKeyDown( event ) {
	if ( ! overlayEl || overlayEl.hidden ) {
		return;
	}

	if ( event.key === 'Escape' ) {
		event.preventDefault();
		closeLightbox();
		return;
	}

	if ( event.key === 'ArrowLeft' ) {
		event.preventDefault();
		stepSlide( -1 );
		return;
	}

	if ( event.key === 'ArrowRight' ) {
		event.preventDefault();
		stepSlide( 1 );
		return;
	}

	if ( event.key === 'Tab' ) {
		const focusables = [ closeBtn, prevBtn, nextBtn ].filter(
			( btn ) => btn && ! btn.hidden
		);
		if ( focusables.length === 0 ) {
			return;
		}
		const first = focusables[ 0 ];
		const last = focusables[ focusables.length - 1 ];
		const active = window.document.activeElement;

		if ( event.shiftKey && active === first ) {
			event.preventDefault();
			last.focus();
		} else if ( ! event.shiftKey && active === last ) {
			event.preventDefault();
			first.focus();
		}
	}
}

/**
 * Lazily constructs the shared singleton DOM overlay on first interaction.
 */
function ensureLightboxDom() {
	if ( overlayEl ) {
		return;
	}

	overlayEl = document.createElement( 'div' );
	overlayEl.className = 'efc-lightbox';
	overlayEl.setAttribute( 'role', 'dialog' );
	overlayEl.setAttribute( 'aria-modal', 'true' );
	overlayEl.setAttribute( 'aria-label', 'Fullscreen image viewer' );
	overlayEl.hidden = true;

	overlayEl.innerHTML = `
		<div class="efc-lightbox__topbar">
			<div class="efc-lightbox__counter" aria-live="polite"></div>
			<button type="button" class="efc-lightbox__btn efc-lightbox__close" aria-label="Close fullscreen viewer">
				<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
					<path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</button>
		</div>
		<div class="efc-lightbox__stage">
			<button type="button" class="efc-lightbox__btn efc-lightbox__nav efc-lightbox__prev" aria-label="Previous image">
				<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
					<path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</button>
			<figure class="efc-lightbox__figure">
				<img class="efc-lightbox__image" alt="" draggable="false" decoding="async" />
			</figure>
			<button type="button" class="efc-lightbox__btn efc-lightbox__nav efc-lightbox__next" aria-label="Next image">
				<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
					<path d="M9 6L15 12L9 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</button>
		</div>
	`;

	document.body.appendChild( overlayEl );

	imgEl = overlayEl.querySelector( '.efc-lightbox__image' );
	counterEl = overlayEl.querySelector( '.efc-lightbox__counter' );
	prevBtn = overlayEl.querySelector( '.efc-lightbox__prev' );
	nextBtn = overlayEl.querySelector( '.efc-lightbox__next' );
	closeBtn = overlayEl.querySelector( '.efc-lightbox__close' );
	stageEl = overlayEl.querySelector( '.efc-lightbox__stage' );

	imgEl.addEventListener( 'load', () => {
		imgEl.classList.remove( 'is-loading' );
	} );
	imgEl.addEventListener( 'error', () => {
		imgEl.classList.remove( 'is-loading' );
	} );

	closeBtn.addEventListener( 'click', closeLightbox );
	prevBtn.addEventListener( 'click', ( event ) => {
		event.stopPropagation();
		stepSlide( -1 );
	} );
	nextBtn.addEventListener( 'click', ( event ) => {
		event.stopPropagation();
		stepSlide( 1 );
	} );

	// Close when clicking the dark backdrop outside the image or buttons.
	overlayEl.addEventListener( 'click', ( event ) => {
		if (
			event.target === overlayEl ||
			event.target === stageEl ||
			event.target.classList.contains( 'efc-lightbox__figure' )
		) {
			closeLightbox();
		}
	} );

	// Touch / pointer swipe navigation on mobile & tablet.
	stageEl.addEventListener( 'pointerdown', ( event ) => {
		if ( event.target.closest( 'button' ) ) {
			return;
		}
		pointerStartX = event.clientX;
		pointerStartY = event.clientY;
	} );

	stageEl.addEventListener( 'pointerup', ( event ) => {
		if ( pointerStartX === null || pointerStartY === null ) {
			return;
		}
		const dx = event.clientX - pointerStartX;
		const dy = event.clientY - pointerStartY;
		pointerStartX = null;
		pointerStartY = null;

		if ( Math.abs( dx ) > 45 && Math.abs( dx ) > Math.abs( dy ) * 1.2 ) {
			if ( dx < 0 ) {
				stepSlide( 1 );
			} else {
				stepSlide( -1 );
			}
		}
	} );

	stageEl.addEventListener( 'pointercancel', () => {
		pointerStartX = null;
		pointerStartY = null;
	} );
}

/**
 * Opens the lightbox for a specific gallery block and starting slide index.
 *
 * @param {Array}       items       Array of { src, alt } objects.
 * @param {number}      startIndex  Clicked item index.
 * @param {boolean}     counterFlag Whether to display the "1 / N" counter.
 * @param {HTMLElement} triggerEl   Clicked button element to restore focus on close.
 */
function openLightbox( items, startIndex, counterFlag, triggerEl ) {
	if ( ! Array.isArray( items ) || items.length === 0 ) {
		return;
	}

	ensureLightboxDom();

	activeItems = items;
	activeIndex = Math.max( 0, Math.min( startIndex, items.length - 1 ) );
	showCounter = counterFlag;
	lastFocusedTrigger = triggerEl || null;

	overlayEl.hidden = false;
	// Trigger CSS fade-in on next frame.
	window.requestAnimationFrame( () => {
		if ( overlayEl ) {
			overlayEl.classList.add( 'is-open' );
		}
	} );

	document.documentElement.classList.add( 'efc-lightbox-scroll-lock' );
	document.addEventListener( 'keydown', handleKeyDown );

	renderCurrentSlide();
	closeBtn.focus();
}

/**
 * Binds click listeners to a single Lightbox-enabled Gallery block.
 *
 * @param {HTMLElement} galleryRoot Gallery block wrapper element.
 */
function initGalleryLightbox( galleryRoot ) {
	if ( galleryRoot.dataset.efcLightboxReady === 'true' ) {
		return;
	}
	galleryRoot.dataset.efcLightboxReady = 'true';

	const triggers = Array.from(
		galleryRoot.querySelectorAll( '.efc-lightbox-trigger' )
	);
	if ( triggers.length === 0 ) {
		return;
	}

	const counterEnabled =
		galleryRoot.getAttribute( 'data-efc-lightbox-counter' ) !== 'false';

	const items = triggers.map( ( btn ) => {
		const fallbackImg = btn.querySelector( 'img' );
		return {
			src:
				btn.getAttribute( 'data-efc-full-src' ) ||
				fallbackImg?.currentSrc ||
				fallbackImg?.src ||
				'',
			alt:
				btn.getAttribute( 'data-efc-alt' ) ||
				fallbackImg?.alt ||
				'',
		};
	} );

	triggers.forEach( ( btn, index ) => {
		btn.addEventListener( 'click', ( event ) => {
			event.preventDefault();
			openLightbox( items, index, counterEnabled, btn );
		} );
	} );
}

/**
 * Discovers all Lightbox-enabled Gallery blocks on the page.
 */
function initAllLightboxes() {
	const galleries = document.querySelectorAll(
		'.wp-block-elementary-fse-carousel[data-efc-lightbox="true"]'
	);
	galleries.forEach( initGalleryLightbox );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initAllLightboxes );
} else {
	initAllLightboxes();
}