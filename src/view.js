/**
 * Elementary Gallery — Modular Swiper Frontend Controller (v2.2.2).
 * Breakpoints: Mobile (0-767px), Tablet (768-1024px), Desktop (1025px+).
 */
import Swiper from 'swiper';
import { Navigation, Pagination, Autoplay } from 'swiper/modules';
import 'swiper/css';

/**
 * Determines the active breakpoint key matching Gutenberg preview thresholds.
 *
 * @return {'mobile'|'tablet'|'desktop'} Active breakpoint key.
 */
function getActiveBreakpoint() {
	if ( window.matchMedia( '(max-width: 767px)' ).matches ) {
		return 'mobile';
	}
	if ( window.matchMedia( '(max-width: 1024px)' ).matches ) {
		return 'tablet';
	}
	return 'desktop';
}

/**
 * Attaches media query change listener with Safari fallback support.
 *
 * @param {MediaQueryList} mql      Media query list object.
 * @param {Function}       callback Change handler.
 */
function bindMediaQuery( mql, callback ) {
	if ( typeof mql.addEventListener === 'function' ) {
		mql.addEventListener( 'change', callback );
	} else if ( typeof mql.addListener === 'function' ) {
		mql.addListener( callback );
	}
}

/**
 * Shuffles .swiper-slide elements inside .swiper-wrapper in-place using the Fisher-Yates algorithm
 * before Swiper initializes, enabling cache-friendly per-visit randomness with zero extra HTTP requests.
 *
 * @param {HTMLElement} viewportEl Swiper viewport container.
 */
function shuffleSlidesOnInit( viewportEl ) {
	const wrapperEl = viewportEl.querySelector( '.swiper-wrapper' );
	if ( ! wrapperEl ) {
		return;
	}

	const slides = Array.from( wrapperEl.children ).filter( ( node ) =>
		node.classList.contains( 'swiper-slide' )
	);

	if ( slides.length <= 1 ) {
		return;
	}

	for ( let i = slides.length - 1; i > 0; i-- ) {
		const j = Math.floor( Math.random() * ( i + 1 ) );
		if ( j !== i ) {
			const temp = slides[ i ];
			slides[ i ] = slides[ j ];
			slides[ j ] = temp;
		}
	}

	const fragment = document.createDocumentFragment();
	slides.forEach( ( slideNode ) => {
		fragment.appendChild( slideNode );
	} );
	wrapperEl.appendChild( fragment );
}

/**
 * Initializes a single Elementary Gallery carousel block instance.
 *
 * @param {HTMLElement} rootEl Block root wrapper element.
 */
function initCarouselInstance( rootEl ) {
	if ( rootEl.dataset.efcReady === 'true' ) {
		return;
	}

	const rawConfig = rootEl.getAttribute( 'data-efc-config' );
	if ( ! rawConfig ) {
		return;
	}

	let config;
	try {
		config = JSON.parse( rawConfig );
	} catch ( error ) {
		return;
	}

	const stageEl = rootEl.querySelector( '.efc-carousel-stage' );
	const viewportEl = rootEl.querySelector( '.efc-carousel-viewport' );
	const prevEl = rootEl.querySelector( '.efc-arrow--prev' );
	const nextEl = rootEl.querySelector( '.efc-arrow--next' );
	const paginationEl = rootEl.querySelector( '.efc-pagination' );

	if ( ! viewportEl ) {
		return;
	}

	rootEl.dataset.efcReady = 'true';

	// Layer 2 Hybrid Randomness: shuffle server-rendered pool once before Swiper mounts.
	if ( config.shuffleOnInit === true ) {
		shuffleSlidesOnInit( viewportEl );
	}

	// Stamp canonical logical order after optional shuffle so Lightbox and breakpoint remounts stay synced.
	const wrapperEl = viewportEl.querySelector( '.swiper-wrapper' );
	const canonicalSlides = wrapperEl
		? Array.from( wrapperEl.children ).filter( ( node ) =>
				node.classList.contains( 'swiper-slide' )
		  )
		: [];

	canonicalSlides.forEach( ( slideNode, index ) => {
		slideNode.dataset.efcOrder = String( index );
	} );

	let swiperInstance = null;
	let currentBreakpoint = null;
	let isLightboxOpen = false;

	const mountForBreakpoint = ( breakpointKey ) => {
		const profile = config[ breakpointKey ] || config.desktop;
		if ( ! profile ) {
			return;
		}

		if ( swiperInstance ) {
			swiperInstance.destroy( true, true );
			swiperInstance = null;

			// Restore canonical slide sequence in case Swiper v11 loop mutated DOM order.
			if ( wrapperEl && canonicalSlides.length > 1 ) {
				const fragment = document.createDocumentFragment();
				canonicalSlides.forEach( ( slideNode ) => {
					fragment.appendChild( slideNode );
				} );
				wrapperEl.appendChild( fragment );
			}
		}

		const spv = Math.max( 1, Number( profile.slidesPerView ) || 1 );
		const rawSpg = Math.max( 1, Number( profile.slidesPerGroup ) || 1 );
		const gap = Math.max( 0, Number( profile.gap ) || 0 );
		const totalSlides = Number( config.totalSlides ) || 0;

		// Few-images guard: disable loop, arrows, dots, and dragging if slides <= spv.
		const canSlide = totalSlides > spv;
		const enableLoop = Boolean( config.infiniteLoop && canSlide );

		// Ensure Swiper v11 always has enough slides for seamless loop stepping.
		const effectiveSpg = ! canSlide
			? 1
			: enableLoop
			? Math.max( 1, Math.min( rawSpg, totalSlides - spv ) )
			: Math.max( 1, Math.min( rawSpg, totalSlides ) );

		const enableArrows = Boolean(
			profile.showArrows && canSlide && prevEl && nextEl
		);
		const enableDots = Boolean(
			profile.showDots && canSlide && paginationEl
		);
		const enableAutoplay = Boolean( config.autoplay && canSlide );

		if ( prevEl && nextEl ) {
			prevEl.hidden = ! enableArrows;
			nextEl.hidden = ! enableArrows;
		}
		if ( paginationEl ) {
			paginationEl.hidden = ! enableDots;
			if ( ! enableDots ) {
				paginationEl.innerHTML = '';
			}
		}

		swiperInstance = new Swiper( viewportEl, {
			modules: [ Navigation, Pagination, Autoplay ],
			slidesPerView: spv,
			slidesPerGroup: effectiveSpg,
			spaceBetween: gap,
			speed: Number( config.transitionSpeed ) || 500,
			loop: enableLoop,
			watchOverflow: true,
			allowTouchMove: canSlide,
			grabCursor: canSlide,
			preventClicks: true,
			preventClicksPropagation: true,
			navigation: enableArrows
				? {
						prevEl,
						nextEl,
				  }
				: false,
			pagination: enableDots
				? {
						el: paginationEl,
						clickable: true,
						renderBullet: ( index, className ) =>
							`<button type="button" class="efc-dot ${ className }" aria-label="Go to slide ${
								index + 1
							}"></button>`,
				  }
				: false,
			autoplay: enableAutoplay
				? {
						delay: Number( config.autoplayDelay ) || 3500,
						disableOnInteraction: false,
						pauseOnMouseEnter: false,
				  }
				: false,
		} );

		if ( isLightboxOpen && swiperInstance?.autoplay ) {
			swiperInstance.autoplay.stop();
		}
	};

	// Pause autoplay cleanly when mouse pointer hovers anywhere over the carousel stage (including outside arrows).
	if ( config.autoplay && config.pauseOnHover && stageEl ) {
		stageEl.addEventListener( 'pointerenter', ( event ) => {
			if (
				event.pointerType === 'mouse' &&
				swiperInstance?.params?.autoplay &&
				swiperInstance?.autoplay
			) {
				swiperInstance.autoplay.stop();
			}
		} );
		stageEl.addEventListener( 'pointerleave', ( event ) => {
			if (
				! isLightboxOpen &&
				event.pointerType === 'mouse' &&
				swiperInstance?.params?.autoplay &&
				swiperInstance?.autoplay
			) {
				swiperInstance.autoplay.start();
			}
		} );
	}

	// Pause background autoplay while fullscreen lightbox is open.
	if ( config.autoplay ) {
		document.addEventListener( 'efc:lightbox-open', () => {
			isLightboxOpen = true;
			if (
				swiperInstance?.params?.autoplay &&
				swiperInstance?.autoplay
			) {
				swiperInstance.autoplay.stop();
			}
		} );
		document.addEventListener( 'efc:lightbox-close', () => {
			isLightboxOpen = false;
			if (
				swiperInstance?.params?.autoplay &&
				swiperInstance?.autoplay
			) {
				swiperInstance.autoplay.start();
			}
		} );
	}

	const syncBreakpoint = () => {
		const nextBreakpoint = getActiveBreakpoint();
		if ( nextBreakpoint !== currentBreakpoint ) {
			currentBreakpoint = nextBreakpoint;
			mountForBreakpoint( nextBreakpoint );
		}
	};

	syncBreakpoint();
	bindMediaQuery( window.matchMedia( '(max-width: 767px)' ), syncBreakpoint );
	bindMediaQuery(
		window.matchMedia( '(min-width: 1025px)' ),
		syncBreakpoint
	);
}

/**
 * Discovers and initializes all carousel blocks on the page.
 */
function initAllCarousels() {
	const blocks = document.querySelectorAll(
		'.wp-block-elementary-fse-carousel[data-efc-config]'
	);
	blocks.forEach( initCarouselInstance );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initAllCarousels );
} else {
	initAllCarousels();
}