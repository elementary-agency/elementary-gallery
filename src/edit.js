/**
 * Elementary FSE Carousel — Block Editor Component (v2.2.1).
 */
import { __, sprintf } from '@wordpress/i18n';
import { useState, useEffect, useMemo } from '@wordpress/element';
import { useSelect, useRegistry } from '@wordpress/data';
import { parse } from '@wordpress/blocks';
import {
	useBlockProps,
	InspectorControls,
	BlockControls,
	MediaUpload,
	MediaUploadCheck,
	MediaPlaceholder,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	ToggleControl,
	SelectControl,
	TextControl,
	Button,
	ToolbarGroup,
	ToolbarButton,
	Dropdown,
	ColorPalette,
	ColorIndicator,
	BaseControl,
	Notice,
} from '@wordpress/components';

const DEFAULT_IMAGE_SIZES = [
	{ label: 'Thumbnail', value: 'thumbnail' },
	{ label: 'Medium', value: 'medium' },
	{ label: 'Medium Large', value: 'medium_large' },
	{ label: 'Large', value: 'large' },
	{ label: 'Full', value: 'full' },
];

const DISPLAY_MODE_OPTIONS = [
	{ label: 'Carousel', value: 'carousel' },
	{ label: 'Gallery', value: 'gallery' },
];

const IMAGE_SOURCE_OPTIONS = [
	{ label: 'Manual', value: 'manual' },
	{ label: 'From Page', value: 'from_page' },
];

const ITEM_ORDER_OPTIONS = [
	{ label: 'Random', value: 'random' },
	{ label: 'Original', value: 'original' },
	{ label: 'Reverse', value: 'reverse' },
];

const ASPECT_RATIO_OPTIONS = [
	{ label: 'Original', value: 'original' },
	{ label: '2:3', value: '2:3' },
	{ label: '3:4', value: '3:4' },
	{ label: '4:5', value: '4:5' },
	{ label: '1:1', value: '1:1' },
	{ label: '4:3', value: '4:3' },
	{ label: '3:2', value: '3:2' },
	{ label: '16:9', value: '16:9' },
];

const VALID_RATIOS = new Set(
	ASPECT_RATIO_OPTIONS.map( ( opt ) => opt.value )
);

const OBJECT_FIT_OPTIONS = [
	{ label: 'Cover', value: 'cover' },
	{ label: 'Contain', value: 'contain' },
];

const ARROW_POSITION_OPTIONS = [
	{ label: 'Inside', value: 'inside' },
	{ label: 'Outside', value: 'outside' },
];

const TITLE_ALIGN_OPTIONS = [
	{ label: 'Left', value: 'left' },
	{ label: 'Center', value: 'center' },
	{ label: 'Right', value: 'right' },
];

const TITLE_WEIGHT_OPTIONS = [
	{ label: 'Regular (400)', value: '400' },
	{ label: 'Medium (500)', value: '500' },
	{ label: 'Semi Bold (600)', value: '600' },
	{ label: 'Bold (700)', value: '700' },
];

const DEVICES = [
	{ id: 'Desktop', label: 'Desktop', short: 'D' },
	{ id: 'Tablet', label: 'Tablet', short: 'T' },
	{ id: 'Mobile', label: 'Mobile', short: 'M' },
];

/**
 * Strips leading '#' and whitespace from an HTML anchor string.
 *
 * @param {string} rawAnchor Raw anchor text.
 * @return {string} Normalized anchor.
 */
function normalizeAnchor( rawAnchor ) {
	if ( typeof rawAnchor !== 'string' ) {
		return '';
	}
	return rawAnchor.trim().replace( /^#+/, '' ).trim();
}

/**
 * Extracts normalized HTML anchor from a parsed block node.
 *
 * @param {Object} parsedBlock Parsed block from @wordpress/blocks parse().
 * @return {string} Normalized anchor or empty string.
 */
function extractBlockAnchor( parsedBlock ) {
	if (
		parsedBlock?.attributes?.anchor &&
		typeof parsedBlock.attributes.anchor === 'string'
	) {
		return normalizeAnchor( parsedBlock.attributes.anchor );
	}
	if (
		parsedBlock?.originalContent &&
		typeof parsedBlock.originalContent === 'string'
	) {
		const match = parsedBlock.originalContent.match(
			/\bid=(["'])([^"']+)\1/i
		);
		if ( match && match[ 2 ] ) {
			return normalizeAnchor( match[ 2 ] );
		}
	}
	return '';
}

/**
 * Recursively collects deduplicated manual gallery images from parsed blocks
 * (including nested containers and core/block synced patterns) in the editor.
 *
 * @param {Array}    blocks           Parsed block list.
 * @param {string}   targetAnchor     Normalized anchor filter.
 * @param {Function} getPatternBlocks Resolver for core/block ref IDs.
 * @param {Set}      visitedPatterns  Visited pattern IDs to prevent loops.
 * @param {Array}    collected        Accumulator array.
 * @param {Set}      seenKeys         Deduplication key set.
 */
function collectImagesFromEditorBlocks(
	blocks,
	targetAnchor,
	getPatternBlocks,
	visitedPatterns,
	collected,
	seenKeys
) {
	if ( ! Array.isArray( blocks ) ) {
		return;
	}

	blocks.forEach( ( block ) => {
		if ( ! block || typeof block !== 'object' ) {
			return;
		}

		if ( block.name === 'elementary/fse-carousel' ) {
			const attrs = block.attributes || {};
			const source = attrs.imageSource || 'manual';

			if ( source === 'manual' ) {
				let matchesAnchor = true;
				if ( targetAnchor !== '' ) {
					const blockAnchor = extractBlockAnchor( block );
					matchesAnchor =
						blockAnchor !== '' && blockAnchor === targetAnchor;
				}

				if ( matchesAnchor && Array.isArray( attrs.images ) ) {
					attrs.images.forEach( ( img ) => {
						if ( ! img || typeof img !== 'object' ) {
							return;
						}
						const idNum = Number( img.id ) || 0;
						const urlStr =
							typeof img.url === 'string' ? img.url.trim() : '';
						const key =
							idNum > 0
								? `id:${ idNum }`
								: urlStr !== ''
								? `url:${ urlStr }`
								: '';

						if ( key && ! seenKeys.has( key ) ) {
							seenKeys.add( key );
							collected.push( img );
						}
					} );
				}
			}
		}

		if ( block.name === 'core/block' && block.attributes?.ref ) {
			const patternId = Number( block.attributes.ref ) || 0;
			if (
				patternId > 0 &&
				! visitedPatterns.has( patternId ) &&
				typeof getPatternBlocks === 'function'
			) {
				visitedPatterns.add( patternId );
				const patternInnerBlocks = getPatternBlocks( patternId );
				if ( Array.isArray( patternInnerBlocks ) ) {
					collectImagesFromEditorBlocks(
						patternInnerBlocks,
						targetAnchor,
						getPatternBlocks,
						visitedPatterns,
						collected,
						seenKeys
					);
				}
			}
		}

		if ( Array.isArray( block.innerBlocks ) && block.innerBlocks.length > 0 ) {
			collectImagesFromEditorBlocks(
				block.innerBlocks,
				targetAnchor,
				getPatternBlocks,
				visitedPatterns,
				collected,
				seenKeys
			);
		}
	} );
}

/**
 * Checks whether a CSS color string represents full transparency.
 *
 * @param {string} colorValue Color string.
 * @return {boolean} True when fully transparent.
 */
function isTransparentColor( colorValue ) {
	if ( ! colorValue ) {
		return true;
	}
	const normalized = String( colorValue ).trim().toLowerCase();
	return (
		normalized === 'transparent' ||
		normalized === 'rgba(0, 0, 0, 0)' ||
		normalized === 'rgba(0,0,0,0)' ||
		/^#[0-9a-f]{6}00$/.test( normalized )
	);
}

/**
 * Builds multi-origin color palettes (Theme, Custom, and Default + Transparent/Neutrals).
 *
 * @param {Object} blockEditorSettings Settings object from core/block-editor.
 * @return {Array} Multi-origin palette groups for ColorPalette.
 */
function buildEditorColorPalettes( blockEditorSettings ) {
	const rawFeaturesPalette =
		blockEditorSettings?.color?.palette ||
		blockEditorSettings?.__experimentalFeatures?.color?.palette ||
		{};

	const normalizeList = ( list ) => {
		if ( ! Array.isArray( list ) ) {
			return [];
		}
		return list
			.filter(
				( item ) =>
					item &&
					typeof item.color === 'string' &&
					item.color.trim() !== ''
			)
			.map( ( item ) => ( {
				name: item.name || item.slug || item.color,
				color: item.color,
			} ) );
	};

	const themeOrigins = normalizeList( rawFeaturesPalette.theme );
	const customOrigins = normalizeList( rawFeaturesPalette.custom );
	const defaultOrigins = normalizeList( rawFeaturesPalette.default );
	const legacyColors = normalizeList( blockEditorSettings?.colors );

	const themePalette =
		themeOrigins.length > 0 ? themeOrigins : legacyColors;
	const knownColors = new Set(
		[ ...themePalette, ...customOrigins ].map( ( c ) =>
			c.color.toLowerCase()
		)
	);
	const extraLegacy = legacyColors.filter(
		( c ) => ! knownColors.has( c.color.toLowerCase() )
	);
	const customPalette = [ ...customOrigins, ...extraLegacy ];

	const essentialDefaults = [
		{
			name: __( 'Transparent', 'elementary-gallery' ),
			color: 'transparent',
		},
		{
			name: __( 'White', 'elementary-gallery' ),
			color: '#FFFFFF',
		},
		{
			name: __( 'Light Gray', 'elementary-gallery' ),
			color: '#E5E7EB',
		},
		{
			name: __( 'Medium Gray', 'elementary-gallery' ),
			color: '#9CA3AF',
		},
		{
			name: __( 'Dark Gray', 'elementary-gallery' ),
			color: '#374151',
		},
		{
			name: __( 'Black', 'elementary-gallery' ),
			color: '#000000',
		},
	];

	const seenDefaults = new Set(
		essentialDefaults.map( ( c ) => c.color.toLowerCase() )
	);
	const mergedDefaults = [ ...essentialDefaults ];
	defaultOrigins.forEach( ( item ) => {
		const lower = item.color.toLowerCase();
		if ( ! seenDefaults.has( lower ) ) {
			seenDefaults.add( lower );
			mergedDefaults.push( item );
		}
	} );

	const groups = [];
	if ( themePalette.length > 0 ) {
		groups.push( {
			name: __( 'Theme', 'elementary-gallery' ),
			colors: themePalette,
		} );
	}
	if ( customPalette.length > 0 ) {
		groups.push( {
			name: __( 'Custom', 'elementary-gallery' ),
			colors: customPalette,
		} );
	}
	groups.push( {
		name: __( 'Default', 'elementary-gallery' ),
		colors: mergedDefaults,
	} );

	return groups;
}

/**
 * Normalizes a WordPress media object into a lightweight gallery item,
 * preserving existing custom title or linkUrl if matched.
 *
 * @param {Object} media        Raw media item from Media Library.
 * @param {Object} existingItem Optional existing stored item to preserve custom fields.
 * @return {Object|null} Normalized image item.
 */
function normalizeMediaItem( media, existingItem = null ) {
	if ( ! media || ! media.id ) {
		return null;
	}
	const rawSizes = media.sizes || media?.media_details?.sizes || {};
	const normalizedSizes = {};
	Object.keys( rawSizes ).forEach( ( key ) => {
		const sizeUrl = rawSizes[ key ]?.url || rawSizes[ key ]?.source_url;
		if ( sizeUrl ) {
			normalizedSizes[ key ] = { url: sizeUrl };
		}
	} );

	const rawMediaTitle =
		typeof media.title === 'string'
			? media.title
			: media.title?.rendered || media.title?.raw || '';

	const preservedTitle =
		existingItem && typeof existingItem.title === 'string'
			? existingItem.title
			: rawMediaTitle;

	const preservedLinkUrl =
		existingItem && typeof existingItem.linkUrl === 'string'
			? existingItem.linkUrl
			: '';

	return {
		id: Number( media.id ),
		url: media.url || media.source_url || '',
		alt: media.alt || media.alt_text || '',
		title: preservedTitle,
		linkUrl: preservedLinkUrl,
		sizes: normalizedSizes,
	};
}

/**
 * Resolves the best available URL for the selected WordPress image size.
 *
 * @param {Object} image       Stored image item.
 * @param {string} imageSize   Selected image size slug.
 * @param {Object} mediaRecord Fresh attachment entity from core store (optional).
 * @return {string} Image URL.
 */
function resolveImageUrl( image, imageSize, mediaRecord ) {
	const freshSizeUrl =
		mediaRecord?.media_details?.sizes?.[ imageSize ]?.source_url;
	if ( freshSizeUrl ) {
		return freshSizeUrl;
	}
	const storedSizeUrl = image?.sizes?.[ imageSize ]?.url;
	if ( storedSizeUrl ) {
		return storedSizeUrl;
	}
	return mediaRecord?.source_url || image?.url || '';
}

/**
 * Reusable header label with synced Desktop / Tablet / Mobile switcher pills.
 *
 * @param {Object}   props                Component props.
 * @param {string}   props.label          Control label.
 * @param {string}   props.activeDevice   Current editor device ('Desktop'|'Tablet'|'Mobile').
 * @param {Function} props.onSelectDevice Callback to switch Gutenberg preview device.
 * @return {JSX.Element} Header element.
 */
function ResponsiveLabel( { label, activeDevice, onSelectDevice } ) {
	return (
		<span className="efc-responsive-label">
			<span className="efc-responsive-label__text">{ label }</span>
			<span
				className="efc-device-pills"
				role="group"
				aria-label={ __(
					'Responsive device selector',
					'elementary-gallery'
				) }
			>
				{ DEVICES.map( ( device ) => {
					const isActive = activeDevice === device.id;
					return (
						<button
							key={ device.id }
							type="button"
							className={ `efc-device-pill${
								isActive ? ' is-active' : ''
							}` }
							onClick={ () => onSelectDevice( device.id ) }
							title={ sprintf(
								/* translators: %s: Device name (Desktop, Tablet, Mobile). */
								__(
									'Switch to %s view',
									'elementary-gallery'
								),
								device.label
							) }
							aria-label={ sprintf(
								/* translators: %s: Device name (Desktop, Tablet, Mobile). */
								__(
									'Switch to %s view',
									'elementary-gallery'
								),
								device.label
							) }
							aria-pressed={ isActive }
						>
							{ device.short }
						</button>
					);
				} ) }
			</span>
		</span>
	);
}

/**
 * Multi-origin popover color picker supporting Theme, Custom, Default palettes, Alpha, and Transparent.
 *
 * @param {Object}   props              Component props.
 * @param {string}   props.label        Control label.
 * @param {string}   props.value        Current color value.
 * @param {string}   props.defaultValue Default fallback color.
 * @param {Array}    props.palettes     Multi-origin palette groups.
 * @param {boolean}  props.enableAlpha  Whether alpha transparency is enabled.
 * @param {Function} props.onChange     Color change handler.
 * @return {JSX.Element} Color control row.
 */
function ThemeColorControl( {
	label,
	value,
	defaultValue,
	palettes,
	enableAlpha = true,
	onChange,
} ) {
	const transparentActive = isTransparentColor( value );
	const displayValue = transparentActive
		? __( 'Transparent', 'elementary-gallery' )
		: value;

	return (
		<div className="efc-color-row">
			<span className="efc-color-row__label">{ label }</span>
			<Dropdown
				popoverProps={ { placement: 'left-start' } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<button
						type="button"
						className={ `efc-color-row__trigger${
							transparentActive ? ' is-transparent' : ''
						}` }
						onClick={ onToggle }
						aria-expanded={ isOpen }
						aria-label={ sprintf(
							/* translators: %s: Color setting label. */
							__( 'Select %s', 'elementary-gallery' ),
							label
						) }
					>
						<ColorIndicator
							colorValue={
								transparentActive ? 'transparent' : value
							}
						/>
						<span className="efc-color-row__value">
							{ displayValue }
						</span>
					</button>
				) }
				renderContent={ () => (
					<div className="efc-color-popover">
						<div className="efc-color-popover__header">
							<span>{ label }</span>
							<div className="efc-color-popover__actions">
								<Button
									variant={
										transparentActive
											? 'secondary'
											: 'tertiary'
									}
									size="small"
									onClick={ () => onChange( 'transparent' ) }
								>
									{ __(
										'Transparent',
										'elementary-gallery'
									) }
								</Button>
								<Button
									variant="tertiary"
									size="small"
									onClick={ () => onChange( defaultValue ) }
								>
									{ __( 'Reset', 'elementary-gallery' ) }
								</Button>
							</div>
						</div>
						<ColorPalette
							colors={ palettes }
							value={ value }
							onChange={ ( nextColor ) =>
								onChange( nextColor || 'transparent' )
							}
							enableAlpha={ enableAlpha }
							clearable={ false }
						/>
					</div>
				) }
			/>
		</div>
	);
}

export default function Edit( { attributes, setAttributes } ) {
	const {
		widthDesktop,
		widthTablet,
		widthMobile,
		displayMode,
		imageSource,
		sourcePageId,
		sourceAnchor,
		itemLimit,
		itemOrder,
		images,
		imageSize,
		aspectRatio,
		aspectRatioDesktop,
		aspectRatioTablet,
		aspectRatioMobile,
		objectFit,
		columnsDesktop,
		columnsTablet,
		columnsMobile,
		enableLightbox,
		showLightboxCounter,
		slidesPerViewDesktop,
		slidesPerViewTablet,
		slidesPerViewMobile,
		slidesPerGroupDesktop,
		slidesPerGroupTablet,
		slidesPerGroupMobile,
		infiniteLoop,
		autoplay,
		autoplayDelay,
		transitionSpeed,
		pauseOnHover,
		enableHoverZoom,
		zoomScale,
		zoomDuration,
		showArrowsDesktop,
		showArrowsTablet,
		showArrowsMobile,
		arrowPositionDesktop,
		arrowPositionTablet,
		arrowPositionMobile,
		showDotsDesktop,
		showDotsTablet,
		showDotsMobile,
		slideGapDesktop,
		slideGapTablet,
		slideGapMobile,
		imageBorderRadius,
		enableImageShadow,
		cardPadding,
		cardBgColor,
		cardBorderColor,
		cardBorderHoverColor,
		cardBorderWidth,
		cardBorderRadius,
		showTitle,
		enableItemLinks,
		openLinksInNewTab,
		titleAlign,
		titleFontSize,
		titleFontWeight,
		titleColor,
		titleHoverColor,
		titleSpacingTop,
		titleSpacingBottom,
		arrowButtonSizeDesktop,
		arrowButtonSizeTablet,
		arrowButtonSizeMobile,
		arrowIconSizeDesktop,
		arrowIconSizeTablet,
		arrowIconSizeMobile,
		arrowIconStrokeWidth,
		arrowEdgeOffsetDesktop,
		arrowEdgeOffsetTablet,
		arrowEdgeOffsetMobile,
		arrowIconColor,
		arrowIconHoverColor,
		arrowBgColor,
		arrowBgHoverColor,
		arrowBorderColor,
		arrowBorderHoverColor,
		arrowBorderWidth,
		arrowBorderRadius,
		dotSize,
		dotSpacing,
		dotTopSpacing,
		dotInactiveColor,
		dotActiveColor,
	} = attributes;

	const isGalleryMode = displayMode === 'gallery';
	const isFromPage = imageSource === 'from_page';

	const registry = useRegistry();
	const [ arrowColorTab, setArrowColorTab ] = useState( 'normal' );
	const [ cardColorTab, setCardColorTab ] = useState( 'normal' );
	const [ previewIndex, setPreviewIndex ] = useState( 0 );
	const [ draggedIndex, setDraggedIndex ] = useState( null );
	const [ dragOverIndex, setDragOverIndex ] = useState( null );

	// Read active device, editor settings, published pages, and source page content.
	const {
		activeDevice,
		blockEditorSettings,
		editorImageSizes,
		publishedPages,
		sourcePageRecord,
		getPatternBlocks,
	} = useSelect(
		( select ) => {
			let currentDevice = 'Desktop';
			const editorStore = select( 'core/editor' );

			if (
				editorStore &&
				typeof editorStore.getDeviceType === 'function'
			) {
				currentDevice = editorStore.getDeviceType() || 'Desktop';
			} else {
				const editPostStore = select( 'core/edit-post' );
				const editSiteStore = select( 'core/edit-site' );

				if (
					editPostStore &&
					typeof editPostStore.__experimentalGetPreviewDeviceType ===
						'function'
				) {
					currentDevice =
						editPostStore.__experimentalGetPreviewDeviceType() ||
						'Desktop';
				} else if (
					editSiteStore &&
					typeof editSiteStore.__experimentalGetPreviewDeviceType ===
						'function'
				) {
					currentDevice =
						editSiteStore.__experimentalGetPreviewDeviceType() ||
						'Desktop';
				}
			}

			const normalizedDevice = [ 'Desktop', 'Tablet', 'Mobile' ].includes(
				currentDevice
			)
				? currentDevice
				: 'Desktop';

			const settings =
				select( 'core/block-editor' )?.getSettings?.() || {};

			const coreStore = select( 'core' );
			let pagesList = [];
			let pageRecord = null;

			if ( isFromPage && coreStore ) {
				const rawPages = coreStore.getEntityRecords(
					'postType',
					'page',
					{
						per_page: -1,
						status: 'publish',
						orderby: 'title',
						order: 'asc',
					}
				);
				if ( Array.isArray( rawPages ) ) {
					pagesList = rawPages;
				}

				if ( Number( sourcePageId ) > 0 ) {
					pageRecord = coreStore.getEntityRecord(
						'postType',
						'page',
						Number( sourcePageId )
					);
				}
			}

			const resolvePatternBlocks = ( patternId ) => {
				if ( ! coreStore ) {
					return null;
				}
				const patternEntity = coreStore.getEntityRecord(
					'postType',
					'wp_block',
					patternId
				);
				const rawContent =
					patternEntity?.content?.raw ||
					( typeof patternEntity?.content === 'string'
						? patternEntity.content
						: '' );
				if ( ! rawContent ) {
					return null;
				}
				try {
					return parse( rawContent );
				} catch ( err ) {
					return null;
				}
			};

			return {
				activeDevice: normalizedDevice,
				blockEditorSettings: settings,
				editorImageSizes: settings.imageSizes || [],
				publishedPages: pagesList,
				sourcePageRecord: pageRecord,
				getPatternBlocks: resolvePatternBlocks,
			};
		},
		[ isFromPage, sourcePageId ]
	);

	// Resolve source images (either manual array or parsed from selected page + anchor).
	const {
		displayedImages,
		sourceNotice,
	} = useMemo( () => {
		if ( ! isFromPage ) {
			return {
				displayedImages: Array.isArray( images ) ? images : [],
				sourceNotice: null,
			};
		}

		const pageIdNum = Number( sourcePageId ) || 0;
		if ( pageIdNum <= 0 ) {
			return {
				displayedImages: [],
				sourceNotice: {
					status: 'info',
					message: __(
						'Select a source page to preview images dynamically.',
						'elementary-gallery'
					),
				},
			};
		}

		if ( sourcePageRecord === null ) {
			return {
				displayedImages: [],
				sourceNotice: {
					status: 'info',
					message: __(
						'Loading source page content…',
						'elementary-gallery'
					),
				},
			};
		}

		if (
			! sourcePageRecord ||
			sourcePageRecord.status !== 'publish'
		) {
			return {
				displayedImages: [],
				sourceNotice: {
					status: 'warning',
					message: __(
						'The selected source page is unavailable or not published.',
						'elementary-gallery'
					),
				},
			};
		}

		const rawContent =
			sourcePageRecord?.content?.raw ||
			( typeof sourcePageRecord?.content === 'string'
				? sourcePageRecord.content
				: '' );

		if ( ! rawContent.trim() ) {
			return {
				displayedImages: [],
				sourceNotice: {
					status: 'warning',
					message: __(
						'No matching gallery block or images were found on the selected page.',
						'elementary-gallery'
					),
				},
			};
		}

		let parsedBlocks = [];
		try {
			parsedBlocks = parse( rawContent );
		} catch ( err ) {
			parsedBlocks = [];
		}

		const normalizedAnchor = normalizeAnchor( sourceAnchor );
		const collected = [];
		const seenKeys = new Set();
		const visitedPatterns = new Set();

		collectImagesFromEditorBlocks(
			parsedBlocks,
			normalizedAnchor,
			getPatternBlocks,
			visitedPatterns,
			collected,
			seenKeys
		);

		if ( collected.length === 0 ) {
			return {
				displayedImages: [],
				sourceNotice: {
					status: 'warning',
					message:
						normalizedAnchor !== ''
							? sprintf(
									/* translators: %s: Normalized HTML anchor. */
									__(
										'No manual gallery block with anchor "%s" was found on the selected page.',
										'elementary-gallery'
									),
									normalizedAnchor
							  )
							: __(
									'No matching manual gallery block with images was found on the selected page.',
									'elementary-gallery'
							  ),
				},
			};
		}

		const ordered = [ ...collected ];
		if ( itemOrder === 'reverse' ) {
			ordered.reverse();
		}

		const limitNum = Math.max( 0, Number( itemLimit ) || 0 );
		const finalList =
			limitNum > 0 && ordered.length > limitNum
				? ordered.slice( 0, limitNum )
				: ordered;

		return {
			displayedImages: finalList,
			sourceNotice: null,
		};
	}, [
		isFromPage,
		sourcePageId,
		sourceAnchor,
		itemLimit,
		itemOrder,
		images,
		sourcePageRecord,
		getPatternBlocks,
	] );

	// Fetch live attachment records for displayed images.
	const mediaMap = useSelect(
		( select ) => {
			const coreStore = select( 'core' );
			const attachmentMap = {};
			if (
				coreStore &&
				Array.isArray( displayedImages ) &&
				displayedImages.length > 0
			) {
				displayedImages.forEach( ( img ) => {
					if ( img?.id ) {
						const record = coreStore.getMedia( img.id );
						if ( record ) {
							attachmentMap[ img.id ] = record;
						}
					}
				} );
			}
			return attachmentMap;
		},
		[ displayedImages ]
	);

	const editorColorPalettes = useMemo(
		() => buildEditorColorPalettes( blockEditorSettings ),
		[ blockEditorSettings ]
	);

	const pageSelectOptions = useMemo( () => {
		const options = [
			{
				label: __(
					'— Select a page —',
					'elementary-gallery'
				),
				value: '0',
			},
		];
		publishedPages.forEach( ( page ) => {
			const titleText =
				page?.title?.rendered ||
				page?.title?.raw ||
				sprintf(
					/* translators: %d: Page ID. */
					__( 'Page #%d', 'elementary-gallery' ),
					page.id
				);
			options.push( {
				label: `${ titleText } (#${ page.id })`,
				value: String( page.id ),
			} );
		} );
		return options;
	}, [ publishedPages ] );

	// Synchronize device selection back to Gutenberg's top bar device switcher.
	const setPreviewDevice = ( nextDevice ) => {
		const editorDispatch = registry.dispatch( 'core/editor' );
		if (
			editorDispatch &&
			typeof editorDispatch.setDeviceType === 'function'
		) {
			editorDispatch.setDeviceType( nextDevice );
			return;
		}
		const editPostDispatch = registry.dispatch( 'core/edit-post' );
		if (
			editPostDispatch &&
			typeof editPostDispatch.__experimentalSetPreviewDeviceType ===
				'function'
		) {
			editPostDispatch.__experimentalSetPreviewDeviceType( nextDevice );
			return;
		}
		const editSiteDispatch = registry.dispatch( 'core/edit-site' );
		if (
			editSiteDispatch &&
			typeof editSiteDispatch.__experimentalSetPreviewDeviceType ===
				'function'
		) {
			editSiteDispatch.__experimentalSetPreviewDeviceType( nextDevice );
		}
	};

	const imageSizeOptions = useMemo( () => {
		if (
			! Array.isArray( editorImageSizes ) ||
			editorImageSizes.length === 0
		) {
			return DEFAULT_IMAGE_SIZES;
		}
		return editorImageSizes.map( ( size ) => ( {
			label: size.name,
			value: size.slug,
		} ) );
	}, [ editorImageSizes ] );

	const getResponsiveValue = ( baseName ) =>
		attributes[ `${ baseName }${ activeDevice }` ];

	const setResponsiveValue = ( baseName, nextValue ) => {
		setAttributes( {
			[ `${ baseName }${ activeDevice }` ]: nextValue,
		} );
	};

	// Aspect ratio helpers with v1.1.0 single aspectRatio fallback.
	const legacyRatio =
		aspectRatio && VALID_RATIOS.has( aspectRatio )
			? aspectRatio
			: 'original';

	const resolveDeviceAspectRatio = ( rawVal ) => {
		if ( typeof rawVal === 'string' && rawVal !== '' && VALID_RATIOS.has( rawVal ) ) {
			return rawVal;
		}
		return legacyRatio;
	};

	const ratioDesktop = resolveDeviceAspectRatio( aspectRatioDesktop );
	const ratioTablet = resolveDeviceAspectRatio( aspectRatioTablet );
	const ratioMobile = resolveDeviceAspectRatio( aspectRatioMobile );

	const activeAspectRatio =
		activeDevice === 'Desktop'
			? ratioDesktop
			: activeDevice === 'Tablet'
			? ratioTablet
			: ratioMobile;

	const setDeviceAspectRatio = ( nextRatio ) => {
		setAttributes( {
			[ `aspectRatio${ activeDevice }` ]: nextRatio,
		} );
	};

	const ratioToCss = ( ratioVal ) =>
		ratioVal && ratioVal !== 'original'
			? ratioVal.replace( ':', ' / ' )
			: 'auto';

	const activeSlidesPerView = getResponsiveValue( 'slidesPerView' );
	const activeSlidesPerGroup = getResponsiveValue( 'slidesPerGroup' );
	const activeShowArrows = getResponsiveValue( 'showArrows' );
	const activeArrowPosition = getResponsiveValue( 'arrowPosition' );
	const activeShowDots = getResponsiveValue( 'showDots' );
	const activeColumns = getResponsiveValue( 'columns' );
	const activeWidth = getResponsiveValue( 'width' ) ?? 100;

	const imageCount = Array.isArray( displayedImages )
		? displayedImages.length
		: 0;
	const manualImageCount = Array.isArray( images ) ? images.length : 0;

	const canSlideActive = imageCount > activeSlidesPerView;
	const effectiveArrowsActive =
		! isGalleryMode && activeShowArrows && canSlideActive;
	const effectiveDotsActive =
		! isGalleryMode && activeShowDots && canSlideActive;

	const maxStartIndex = Math.max( 0, imageCount - activeSlidesPerView );

	useEffect( () => {
		if ( previewIndex > maxStartIndex ) {
			setPreviewIndex( maxStartIndex );
		}
	}, [ previewIndex, maxStartIndex ] );

	// Manual gallery selection & drag-and-drop sorting handlers.
	const handleSelectGallery = ( selectedMedia ) => {
		if ( ! Array.isArray( selectedMedia ) ) {
			return;
		}
		const currentManual = Array.isArray( images ) ? images : [];
		const existingById = new Map(
			currentManual.map( ( item ) => [ Number( item.id ), item ] )
		);
		const normalized = selectedMedia
			.map( ( media ) =>
				normalizeMediaItem( media, existingById.get( Number( media?.id ) ) )
			)
			.filter( Boolean );
		setAttributes( { images: normalized } );
	};

	const handleAppendImages = ( selectedMedia ) => {
		if ( ! Array.isArray( selectedMedia ) ) {
			return;
		}
		const currentManual = Array.isArray( images ) ? images : [];
		const existingIds = new Set( currentManual.map( ( img ) => img.id ) );
		const appended = selectedMedia
			.map( ( media ) => normalizeMediaItem( media ) )
			.filter( ( item ) => item && ! existingIds.has( item.id ) );
		setAttributes( { images: [ ...currentManual, ...appended ] } );
	};

	const handleUpdateItemField = ( indexToUpdate, fieldName, nextValue ) => {
		const currentManual = Array.isArray( images ) ? images : [];
		const nextImages = currentManual.map( ( item, idx ) =>
			idx === indexToUpdate ? { ...item, [ fieldName ]: nextValue } : item
		);
		setAttributes( { images: nextImages } );
	};

	const handleRemoveImage = ( indexToRemove ) => {
		const currentManual = Array.isArray( images ) ? images : [];
		const nextImages = currentManual.filter(
			( _, idx ) => idx !== indexToRemove
		);
		setAttributes( { images: nextImages } );
	};

	const handleMoveImage = ( fromIndex, toIndex ) => {
		const currentManual = Array.isArray( images ) ? images : [];
		if (
			toIndex < 0 ||
			toIndex >= currentManual.length ||
			fromIndex === toIndex
		) {
			return;
		}
		const reordered = [ ...currentManual ];
		const [ movedItem ] = reordered.splice( fromIndex, 1 );
		reordered.splice( toIndex, 0, movedItem );
		setAttributes( { images: reordered } );
	};

	const handleDragStart = ( index ) => {
		setDraggedIndex( index );
	};

	const handleDragOver = ( event, index ) => {
		event.preventDefault();
		if ( dragOverIndex !== index ) {
			setDragOverIndex( index );
		}
	};

	const handleDrop = ( event, dropIndex ) => {
		event.preventDefault();
		if ( draggedIndex !== null && draggedIndex !== dropIndex ) {
			handleMoveImage( draggedIndex, dropIndex );
		}
		setDraggedIndex( null );
		setDragOverIndex( null );
	};

	const handleDragEnd = () => {
		setDraggedIndex( null );
		setDragOverIndex( null );
	};

	const handlePrevSlide = () => {
		if ( ! canSlideActive ) {
			return;
		}
		setPreviewIndex( ( current ) => {
			const next = current - activeSlidesPerGroup;
			if ( next < 0 ) {
				return infiniteLoop ? maxStartIndex : 0;
			}
			return next;
		} );
	};

	const handleNextSlide = () => {
		if ( ! canSlideActive ) {
			return;
		}
		setPreviewIndex( ( current ) => {
			const next = current + activeSlidesPerGroup;
			if ( next > maxStartIndex ) {
				return infiniteLoop ? 0 : maxStartIndex;
			}
			return next;
		} );
	};

	// Compute per-breakpoint safe padding and arrow positioning CSS custom properties.
	const canSlideDesktop = imageCount > slidesPerViewDesktop;
	const canSlideTablet = imageCount > slidesPerViewTablet;
	const canSlideMobile = imageCount > slidesPerViewMobile;

	const safePadDesktop =
		! isGalleryMode &&
		showArrowsDesktop &&
		canSlideDesktop &&
		arrowPositionDesktop === 'outside'
			? `${ arrowButtonSizeDesktop + arrowEdgeOffsetDesktop }px`
			: '0px';
	const safePadTablet =
		! isGalleryMode &&
		showArrowsTablet &&
		canSlideTablet &&
		arrowPositionTablet === 'outside'
			? `${ arrowButtonSizeTablet + arrowEdgeOffsetTablet }px`
			: '0px';
	const safePadMobile =
		! isGalleryMode &&
		showArrowsMobile &&
		canSlideMobile &&
		arrowPositionMobile === 'outside'
			? `${ arrowButtonSizeMobile + arrowEdgeOffsetMobile }px`
			: '0px';

	const effectiveStrokeWidth = arrowIconStrokeWidth ?? 2;
	const effectiveCardBorderColor = cardBorderColor || 'transparent';
	const effectiveCardBorderHoverColor =
		cardBorderHoverColor && cardBorderHoverColor !== ''
			? cardBorderHoverColor
			: effectiveCardBorderColor;
	const effectiveTitleColor = titleColor || '#374151';
	const effectiveTitleHoverColor =
		titleHoverColor && titleHoverColor !== ''
			? titleHoverColor
			: effectiveTitleColor;

	const cssVariables = {
		'--efc-width-desktop': `${ widthDesktop ?? 100 }%`,
		'--efc-width-tablet': `${ widthTablet ?? 100 }%`,
		'--efc-width-mobile': `${ widthMobile ?? 100 }%`,
		'--efc-cols-desktop': String( columnsDesktop ),
		'--efc-cols-tablet': String( columnsTablet ),
		'--efc-cols-mobile': String( columnsMobile ),
		'--efc-spv-desktop': String( slidesPerViewDesktop ),
		'--efc-spv-tablet': String( slidesPerViewTablet ),
		'--efc-spv-mobile': String( slidesPerViewMobile ),
		'--efc-gap-desktop': `${ slideGapDesktop }px`,
		'--efc-gap-tablet': `${ slideGapTablet }px`,
		'--efc-gap-mobile': `${ slideGapMobile }px`,
		'--efc-stage-pad-desktop': safePadDesktop,
		'--efc-stage-pad-tablet': safePadTablet,
		'--efc-stage-pad-mobile': safePadMobile,
		'--efc-arrow-pos-desktop':
			arrowPositionDesktop === 'outside'
				? '0px'
				: `${ arrowEdgeOffsetDesktop }px`,
		'--efc-arrow-pos-tablet':
			arrowPositionTablet === 'outside'
				? '0px'
				: `${ arrowEdgeOffsetTablet }px`,
		'--efc-arrow-pos-mobile':
			arrowPositionMobile === 'outside'
				? '0px'
				: `${ arrowEdgeOffsetMobile }px`,
		'--efc-arrow-size-desktop': `${ arrowButtonSizeDesktop }px`,
		'--efc-arrow-size-tablet': `${ arrowButtonSizeTablet }px`,
		'--efc-arrow-size-mobile': `${ arrowButtonSizeMobile }px`,
		'--efc-arrow-icon-desktop': `${ arrowIconSizeDesktop }px`,
		'--efc-arrow-icon-tablet': `${ arrowIconSizeTablet }px`,
		'--efc-arrow-icon-mobile': `${ arrowIconSizeMobile }px`,
		'--efc-arrow-stroke-width': String( effectiveStrokeWidth ),
		'--efc-image-radius': `${ imageBorderRadius }px`,
		'--efc-card-padding': `${ cardPadding ?? 0 }px`,
		'--efc-card-bg': cardBgColor || 'transparent',
		'--efc-card-border-color': effectiveCardBorderColor,
		'--efc-card-border-hover-color': effectiveCardBorderHoverColor,
		'--efc-card-border-width': `${ cardBorderWidth ?? 0 }px`,
		'--efc-card-radius': `${ cardBorderRadius ?? 12 }px`,
		'--efc-title-align': titleAlign || 'center',
		'--efc-title-size': `${ titleFontSize ?? 16 }px`,
		'--efc-title-weight': titleFontWeight || '500',
		'--efc-title-color': effectiveTitleColor,
		'--efc-title-hover-color': effectiveTitleHoverColor,
		'--efc-title-spacing-top': `${ titleSpacingTop ?? 16 }px`,
		'--efc-title-spacing-bottom': `${ titleSpacingBottom ?? 4 }px`,
		'--efc-aspect-ratio-desktop': ratioToCss( ratioDesktop ),
		'--efc-aspect-ratio-tablet': ratioToCss( ratioTablet ),
		'--efc-aspect-ratio-mobile': ratioToCss( ratioMobile ),
		'--efc-aspect-ratio': ratioToCss( activeAspectRatio ),
		'--efc-object-fit': objectFit,
		'--efc-zoom-scale': String( zoomScale ),
		'--efc-zoom-duration': `${ zoomDuration }ms`,
		'--efc-transition-speed': `${ transitionSpeed }ms`,
		'--efc-arrow-color': arrowIconColor || 'transparent',
		'--efc-arrow-hover-color': arrowIconHoverColor || 'transparent',
		'--efc-arrow-bg': arrowBgColor || 'transparent',
		'--efc-arrow-hover-bg': arrowBgHoverColor || 'transparent',
		'--efc-arrow-border-color': arrowBorderColor || 'transparent',
		'--efc-arrow-hover-border-color':
			arrowBorderHoverColor || 'transparent',
		'--efc-arrow-border-width': `${ arrowBorderWidth }px`,
		'--efc-arrow-radius': `${ arrowBorderRadius }%`,
		'--efc-dot-size': `${ dotSize }px`,
		'--efc-dot-spacing': `${ dotSpacing }px`,
		'--efc-dot-top-spacing': `${ dotTopSpacing }px`,
		'--efc-dot-inactive-color': dotInactiveColor || 'transparent',
		'--efc-dot-active-color': dotActiveColor || 'transparent',
		'--efc-preview-index': String( previewIndex ),
	};

	const activeRatioIsFixed = activeAspectRatio !== 'original';

	const rootClasses = [
		'efc-carousel-root',
		'efc-editor-root',
		isGalleryMode ? 'efc-mode-gallery' : 'efc-mode-carousel',
		ratioDesktop === 'original'
			? 'efc-ratio-mosaic-desktop'
			: 'efc-ratio-fixed-desktop',
		ratioTablet === 'original'
			? 'efc-ratio-mosaic-tablet'
			: 'efc-ratio-fixed-tablet',
		ratioMobile === 'original'
			? 'efc-ratio-mosaic-mobile'
			: 'efc-ratio-fixed-mobile',
		enableHoverZoom ? 'efc-has-hover-zoom' : '',
		enableImageShadow ? 'efc-has-image-shadow' : '',
		enableLightbox && ! enableItemLinks ? 'efc-has-lightbox' : '',
		activeRatioIsFixed ? 'efc-has-aspect-ratio' : '',
	]
		.filter( Boolean )
		.join( ' ' );

	const blockProps = useBlockProps( {
		className: rootClasses,
		style: cssVariables,
		'data-efc-preview-device': activeDevice.toLowerCase(),
	} );

	const pageSnapIndices = useMemo( () => {
		if ( ! canSlideActive ) {
			return [];
		}
		const snaps = [];
		for (
			let idx = 0;
			idx <= maxStartIndex;
			idx += activeSlidesPerGroup
		) {
			snaps.push( idx );
		}
		if ( snaps[ snaps.length - 1 ] !== maxStartIndex ) {
			snaps.push( maxStartIndex );
		}
		return snaps;
	}, [ canSlideActive, maxStartIndex, activeSlidesPerGroup ] );

	const renderCardContent = ( img, index, mediaRecord ) => {
		const resolvedUrl = resolveImageUrl( img, imageSize, mediaRecord );
		const resolvedAlt = mediaRecord?.alt_text ?? img.alt ?? '';
		const resolvedTitle =
			img.title !== undefined
				? img.title
				: mediaRecord?.title?.rendered || '';

		return (
			<div className="efc-card">
				<div className="efc-card__media">
					<img
						src={ resolvedUrl }
						alt={ resolvedAlt }
						className="efc-card__image"
						draggable="false"
					/>
				</div>
				{ showTitle && (
					<div className="efc-card__title">
						{ ! isFromPage ? (
							<input
								type="text"
								value={ resolvedTitle }
								onChange={ ( e ) =>
									handleUpdateItemField(
										index,
										'title',
										e.target.value
									)
								}
								placeholder={ __(
									'Add title…',
									'elementary-gallery'
								) }
								style={ {
									width: '100%',
									border: 'none',
									background: 'transparent',
									textAlign: 'inherit',
									font: 'inherit',
									color: 'inherit',
									padding: 0,
									margin: 0,
									outline: 'none',
									boxShadow: 'none',
								} }
							/>
						) : (
							resolvedTitle
						) }
					</div>
				) }
				{ enableItemLinks && ! isFromPage && (
					<div
						style={ {
							marginTop: '8px',
							paddingTop: '6px',
							borderTop: '1px dashed rgba(0,0,0,0.12)',
						} }
					>
						<input
							type="url"
							value={ img.linkUrl || '' }
							onChange={ ( e ) =>
								handleUpdateItemField(
									index,
									'linkUrl',
									e.target.value
								)
							}
							placeholder={ __(
								'https:// link URL…',
								'elementary-gallery'
							) }
							style={ {
								width: '100%',
								fontSize: '11px',
								lineHeight: '1.4',
								padding: '4px 6px',
								border: '1px solid #d1d5db',
								borderRadius: '4px',
								background: '#f9fafb',
								color: '#374151',
							} }
						/>
					</div>
				) }
			</div>
		);
	};

	return (
		<>
			{ ! isFromPage && manualImageCount > 0 && (
				<BlockControls>
					<ToolbarGroup>
						<MediaUploadCheck>
							<MediaUpload
								onSelect={ handleSelectGallery }
								allowedTypes={ [ 'image' ] }
								multiple
								gallery
								value={ ( images || [] ).map(
									( img ) => img.id
								) }
								render={ ( { open } ) => (
									<ToolbarButton
										onClick={ open }
										label={ __(
											'Edit Gallery',
											'elementary-gallery'
										) }
									>
										{ __(
											'Edit Gallery',
											'elementary-gallery'
										) }
									</ToolbarButton>
								) }
							/>
						</MediaUploadCheck>
					</ToolbarGroup>
				</BlockControls>
			) }

			{ /* General Tab (Settings) */ }
			<InspectorControls>
				<PanelBody
					title={ __( 'Gallery Media', 'elementary-gallery' ) }
					initialOpen={ true }
				>
					<SelectControl
						label={ __(
							'Image Source',
							'elementary-gallery'
						) }
						value={ imageSource }
						options={ IMAGE_SOURCE_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { imageSource: value } )
						}
					/>

					{ ! isFromPage ? (
						<BaseControl
							label={ __(
								'Gallery Images',
								'elementary-gallery'
							) }
							help={ __(
								'Drag and drop thumbnails below to reorder slides.',
								'elementary-gallery'
							) }
						>
							<MediaUploadCheck>
								<div className="efc-media-actions">
									<MediaUpload
										onSelect={ handleSelectGallery }
										allowedTypes={ [ 'image' ] }
										multiple
										gallery
										value={ ( images || [] ).map(
											( img ) => img.id
										) }
										render={ ( { open } ) => (
											<Button
												variant="secondary"
												onClick={ open }
											>
												{ manualImageCount > 0
													? __(
															'Edit Gallery',
															'elementary-gallery'
													  )
													: __(
															'Select Images',
															'elementary-gallery'
													  ) }
											</Button>
										) }
									/>
									{ manualImageCount > 0 && (
										<MediaUpload
											onSelect={ handleAppendImages }
											allowedTypes={ [ 'image' ] }
											multiple
											render={ ( { open } ) => (
												<Button
													variant="tertiary"
													onClick={ open }
												>
													{ __(
														'Add More',
														'elementary-gallery'
													) }
												</Button>
											) }
										/>
									) }
								</div>
							</MediaUploadCheck>
							{ manualImageCount > 0 && (
								<div
									className="efc-sortable-grid"
									role="list"
									aria-label={ __(
										'Selected gallery images',
										'elementary-gallery'
									) }
								>
									{ images.map( ( img, index ) => {
										const thumbUrl = resolveImageUrl(
											img,
											'thumbnail',
											mediaMap[ img.id ]
										);
										const isDragging =
											draggedIndex === index;
										const isDragOver =
											dragOverIndex === index;
										return (
											<div
												key={ `${ img.id }-${ index }` }
												role="listitem"
												className={ [
													'efc-sortable-item',
													isDragging
														? 'is-dragging'
														: '',
													isDragOver
														? 'is-drag-over'
														: '',
												]
													.filter( Boolean )
													.join( ' ' ) }
												draggable
												onDragStart={ () =>
													handleDragStart( index )
												}
												onDragOver={ ( event ) =>
													handleDragOver(
														event,
														index
													)
												}
												onDrop={ ( event ) =>
													handleDrop( event, index )
												}
												onDragEnd={ handleDragEnd }
											>
												<img
													src={ thumbUrl }
													alt={ img.alt || '' }
													className="efc-sortable-item__img"
												/>
												<div className="efc-sortable-item__controls">
													<button
														type="button"
														className="efc-sortable-btn"
														onClick={ () =>
															handleMoveImage(
																index,
																index - 1
															)
														}
														disabled={ index === 0 }
														aria-label={ __(
															'Move image backward',
															'elementary-gallery'
														) }
													>
														&lsaquo;
													</button>
													<button
														type="button"
														className="efc-sortable-btn"
														onClick={ () =>
															handleMoveImage(
																index,
																index + 1
															)
														}
														disabled={
															index ===
															manualImageCount - 1
														}
														aria-label={ __(
															'Move image forward',
															'elementary-gallery'
														) }
													>
														&rsaquo;
													</button>
													<button
														type="button"
														className="efc-sortable-btn is-remove"
														onClick={ () =>
															handleRemoveImage(
																index
															)
														}
														aria-label={ __(
															'Remove image',
															'elementary-gallery'
														) }
													>
														&times;
													</button>
												</div>
											</div>
										);
									} ) }
								</div>
							) }
						</BaseControl>
					) : (
						<>
							<SelectControl
								label={ __(
									'Source Page',
									'elementary-gallery'
								) }
								value={ String( sourcePageId || 0 ) }
								options={ pageSelectOptions }
								onChange={ ( value ) =>
									setAttributes( {
										sourcePageId: Number( value ) || 0,
									} )
								}
							/>
							<TextControl
								label={ __(
									'Target HTML Anchor',
									'elementary-gallery'
								) }
								value={ sourceAnchor || '' }
								onChange={ ( value ) =>
									setAttributes( {
										sourceAnchor: normalizeAnchor( value ),
									} )
								}
								placeholder={ __(
									'Optional anchor (e.g. featured-gallery)',
									'elementary-gallery'
								) }
								help={ __(
									'Leave empty to pull from all matching gallery blocks on the selected page.',
									'elementary-gallery'
								) }
							/>
							<RangeControl
								label={ __(
									'Item Limit',
									'elementary-gallery'
								) }
								value={ itemLimit ?? 20 }
								onChange={ ( value ) =>
									setAttributes( {
										itemLimit: value ?? 20,
									} )
								}
								min={ 0 }
								max={ 100 }
								step={ 1 }
								help={ __(
									'Maximum images to display (0 = all). Default is 20.',
									'elementary-gallery'
								) }
							/>
							<SelectControl
								label={ __(
									'Item Order',
									'elementary-gallery'
								) }
								value={ itemOrder || 'random' }
								options={ ITEM_ORDER_OPTIONS }
								onChange={ ( value ) =>
									setAttributes( { itemOrder: value } )
								}
							/>
						</>
					) }

					<SelectControl
						label={ __( 'Image Size', 'elementary-gallery' ) }
						value={ imageSize }
						options={ imageSizeOptions }
						onChange={ ( value ) =>
							setAttributes( { imageSize: value } )
						}
					/>
					<SelectControl
						label={
							<ResponsiveLabel
								label={ __(
									'Aspect Ratio',
									'elementary-gallery'
								) }
								activeDevice={ activeDevice }
								onSelectDevice={ setPreviewDevice }
							/>
						}
						value={ activeAspectRatio }
						options={ ASPECT_RATIO_OPTIONS }
						onChange={ ( value ) => setDeviceAspectRatio( value ) }
					/>
					<SelectControl
						label={ __( 'Object Fit', 'elementary-gallery' ) }
						value={ objectFit }
						options={ OBJECT_FIT_OPTIONS }
						disabled={ ! activeRatioIsFixed }
						help={
							! activeRatioIsFixed
								? __(
										'Available when a fixed aspect ratio is selected on the active device.',
										'elementary-gallery'
								  )
								: undefined
						}
						onChange={ ( value ) =>
							setAttributes( { objectFit: value } )
						}
					/>
				</PanelBody>

				<PanelBody
					title={ __( 'Titles & Links', 'elementary-gallery' ) }
					initialOpen={ true }
				>
					<ToggleControl
						label={ __(
							'Show Title Below Image',
							'elementary-gallery'
						) }
						help={ __(
							'Click directly below any card image in the canvas to edit its title.',
							'elementary-gallery'
						) }
						checked={ Boolean( showTitle ) }
						onChange={ ( value ) =>
							setAttributes( { showTitle: value } )
						}
					/>
					<ToggleControl
						label={ __(
							'Enable Card Links',
							'elementary-gallery'
						) }
						help={ __(
							'Makes each card clickable with its own custom URL.',
							'elementary-gallery'
						) }
						checked={ Boolean( enableItemLinks ) }
						onChange={ ( value ) =>
							setAttributes( { enableItemLinks: value } )
						}
					/>
					{ enableItemLinks && (
						<ToggleControl
							label={ __(
								'Open Links in New Tab',
								'elementary-gallery'
							) }
							checked={ Boolean( openLinksInNewTab ) }
							onChange={ ( value ) =>
								setAttributes( { openLinksInNewTab: value } )
							}
						/>
					) }
				</PanelBody>

				<PanelBody
					title={ __( 'Layout', 'elementary-gallery' ) }
					initialOpen={ true }
				>
					<SelectControl
						label={ __( 'Display Mode', 'elementary-gallery' ) }
						value={ displayMode }
						options={ DISPLAY_MODE_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { displayMode: value } )
						}
					/>

					<RangeControl
						label={
							<ResponsiveLabel
								label={ __(
									'Container Width (%)',
									'elementary-gallery'
								) }
								activeDevice={ activeDevice }
								onSelectDevice={ setPreviewDevice }
							/>
						}
						value={ activeWidth }
						onChange={ ( value ) =>
							setResponsiveValue( 'width', value ?? 100 )
						}
						min={ 10 }
						max={ 100 }
						step={ 1 }
						help={ __(
							'Percentage of the parent container width, automatically centered.',
							'elementary-gallery'
						) }
					/>

					{ isGalleryMode ? (
						<RangeControl
							label={
								<ResponsiveLabel
									label={ __(
										'Columns',
										'elementary-gallery'
									) }
									activeDevice={ activeDevice }
									onSelectDevice={ setPreviewDevice }
								/>
							}
							value={ activeColumns }
							onChange={ ( value ) =>
								setResponsiveValue( 'columns', value )
							}
							min={ 1 }
							max={ 8 }
							step={ 1 }
						/>
					) : (
						<>
							<RangeControl
								label={
									<ResponsiveLabel
										label={ __(
											'Slides Per View',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ activeSlidesPerView }
								onChange={ ( value ) =>
									setResponsiveValue( 'slidesPerView', value )
								}
								min={ 1 }
								max={ 8 }
								step={ 1 }
							/>
							<RangeControl
								label={
									<ResponsiveLabel
										label={ __(
											'Slides Per Group',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ activeSlidesPerGroup }
								onChange={ ( value ) =>
									setResponsiveValue(
										'slidesPerGroup',
										value
									)
								}
								min={ 1 }
								max={ 8 }
								step={ 1 }
							/>
						</>
					) }

					<ToggleControl
						label={ __( 'Enable Lightbox', 'elementary-gallery' ) }
						help={
							enableItemLinks
								? __(
										'Lightbox is paused while Card Links are enabled.',
										'elementary-gallery'
								  )
								: __(
										'Opens full-resolution images in a keyboard and touch-enabled fullscreen viewer.',
										'elementary-gallery'
								  )
						}
						disabled={ Boolean( enableItemLinks ) }
						checked={ Boolean( enableLightbox ) }
						onChange={ ( value ) =>
							setAttributes( { enableLightbox: value } )
						}
					/>
					{ enableLightbox && ! enableItemLinks && (
						<ToggleControl
							label={ __(
								'Show Image Counter',
								'elementary-gallery'
							) }
							checked={ showLightboxCounter !== false }
							onChange={ ( value ) =>
								setAttributes( {
									showLightboxCounter: value,
								} )
							}
						/>
					) }
				</PanelBody>

				{ ! isGalleryMode && (
					<>
						<PanelBody
							title={ __(
								'Carousel Behavior',
								'elementary-gallery'
							) }
							initialOpen={ false }
						>
							{ imageCount > 0 && ! canSlideActive && (
								<Notice
									status="info"
									isDismissible={ false }
									className="efc-panel-notice"
								>
									{ __(
										'Infinite loop and navigation arrows are automatically paused on this breakpoint because total images do not exceed Slides Per View.',
										'elementary-gallery'
									) }
								</Notice>
							) }
							<ToggleControl
								label={ __(
									'Infinite Loop',
									'elementary-gallery'
								) }
								checked={ infiniteLoop }
								onChange={ ( value ) =>
									setAttributes( { infiniteLoop: value } )
								}
							/>
							<ToggleControl
								label={ __(
									'Autoplay',
									'elementary-gallery'
								) }
								checked={ autoplay }
								onChange={ ( value ) =>
									setAttributes( { autoplay: value } )
								}
							/>
							<RangeControl
								label={ __(
									'Autoplay Delay (ms)',
									'elementary-gallery'
								) }
								value={ autoplayDelay }
								onChange={ ( value ) =>
									setAttributes( { autoplayDelay: value } )
								}
								min={ 1000 }
								max={ 15000 }
								step={ 100 }
								disabled={ ! autoplay }
							/>
							<RangeControl
								label={ __(
									'Transition Speed (ms)',
									'elementary-gallery'
								) }
								value={ transitionSpeed }
								onChange={ ( value ) =>
									setAttributes( { transitionSpeed: value } )
								}
								min={ 100 }
								max={ 2000 }
								step={ 50 }
							/>
							<ToggleControl
								label={ __(
									'Pause on Hover',
									'elementary-gallery'
								) }
								checked={ pauseOnHover }
								onChange={ ( value ) =>
									setAttributes( { pauseOnHover: value } )
								}
								disabled={ ! autoplay }
							/>
						</PanelBody>

						<PanelBody
							title={ __(
								'Navigation & Pagination Visibility',
								'elementary-gallery'
							) }
							initialOpen={ false }
						>
							<ToggleControl
								label={
									<ResponsiveLabel
										label={ __(
											'Show Arrows',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								checked={ activeShowArrows }
								onChange={ ( value ) =>
									setResponsiveValue( 'showArrows', value )
								}
							/>
							<SelectControl
								label={
									<ResponsiveLabel
										label={ __(
											'Arrow Position',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ activeArrowPosition }
								options={ ARROW_POSITION_OPTIONS }
								onChange={ ( value ) =>
									setResponsiveValue(
										'arrowPosition',
										value
									)
								}
								disabled={ ! activeShowArrows }
							/>
							<ToggleControl
								label={
									<ResponsiveLabel
										label={ __(
											'Show Pagination Dots',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								checked={ activeShowDots }
								onChange={ ( value ) =>
									setResponsiveValue( 'showDots', value )
								}
							/>
						</PanelBody>
					</>
				) }

				<PanelBody
					title={ __( 'Hover Zoom', 'elementary-gallery' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Enable Hover Zoom',
							'elementary-gallery'
						) }
						checked={ enableHoverZoom }
						onChange={ ( value ) =>
							setAttributes( { enableHoverZoom: value } )
						}
					/>
					<RangeControl
						label={ __( 'Zoom Scale', 'elementary-gallery' ) }
						value={ zoomScale }
						onChange={ ( value ) =>
							setAttributes( { zoomScale: value } )
						}
						min={ 1.01 }
						max={ 1.3 }
						step={ 0.01 }
						disabled={ ! enableHoverZoom }
					/>
					<RangeControl
						label={ __(
							'Zoom Transition Duration (ms)',
							'elementary-gallery'
						) }
						value={ zoomDuration }
						onChange={ ( value ) =>
							setAttributes( { zoomDuration: value } )
						}
						min={ 100 }
						max={ 1000 }
						step={ 50 }
						disabled={ ! enableHoverZoom }
					/>
				</PanelBody>
			</InspectorControls>

			{ /* Style Tab (Styles) */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Cards & Frame', 'elementary-gallery' ) }
					initialOpen={ true }
				>
					<RangeControl
						label={
							<ResponsiveLabel
								label={ __( 'Gap', 'elementary-gallery' ) }
								activeDevice={ activeDevice }
								onSelectDevice={ setPreviewDevice }
							/>
						}
						value={ getResponsiveValue( 'slideGap' ) }
						onChange={ ( value ) =>
							setResponsiveValue( 'slideGap', value )
						}
						min={ 0 }
						max={ 80 }
						step={ 1 }
					/>
					<RangeControl
						label={ __(
							'Card Inner Padding',
							'elementary-gallery'
						) }
						value={ cardPadding ?? 0 }
						onChange={ ( value ) =>
							setAttributes( { cardPadding: value ?? 0 } )
						}
						min={ 0 }
						max={ 48 }
						step={ 1 }
					/>
					<RangeControl
						label={ __(
							'Card Border Width',
							'elementary-gallery'
						) }
						value={ cardBorderWidth ?? 0 }
						onChange={ ( value ) =>
							setAttributes( { cardBorderWidth: value ?? 0 } )
						}
						min={ 0 }
						max={ 8 }
						step={ 1 }
					/>
					<RangeControl
						label={ __(
							'Card Border Radius',
							'elementary-gallery'
						) }
						value={ cardBorderRadius ?? 12 }
						onChange={ ( value ) =>
							setAttributes( { cardBorderRadius: value ?? 12 } )
						}
						min={ 0 }
						max={ 64 }
						step={ 1 }
					/>
					<RangeControl
						label={ __(
							'Image Border Radius',
							'elementary-gallery'
						) }
						value={ imageBorderRadius }
						onChange={ ( value ) =>
							setAttributes( { imageBorderRadius: value } )
						}
						min={ 0 }
						max={ 64 }
						step={ 1 }
					/>
					<ToggleControl
						label={ __(
							'Enable Image Drop Shadow',
							'elementary-gallery'
						) }
						checked={ Boolean( enableImageShadow ) }
						onChange={ ( value ) =>
							setAttributes( { enableImageShadow: value } )
						}
					/>

					<div className="efc-state-tabs">
						<div
							role="group"
							className="components-button-group"
							aria-label={ __(
								'Card color state',
								'elementary-gallery'
							) }
						>
							<Button
								variant={
									cardColorTab === 'normal'
										? 'primary'
										: 'secondary'
								}
								aria-pressed={ cardColorTab === 'normal' }
								onClick={ () => setCardColorTab( 'normal' ) }
							>
								{ __( 'Normal', 'elementary-gallery' ) }
							</Button>
							<Button
								variant={
									cardColorTab === 'hover'
										? 'primary'
										: 'secondary'
								}
								aria-pressed={ cardColorTab === 'hover' }
								onClick={ () => setCardColorTab( 'hover' ) }
							>
								{ __( 'Hover', 'elementary-gallery' ) }
							</Button>
						</div>
					</div>

					{ cardColorTab === 'normal' ? (
						<div className="efc-color-group">
							<ThemeColorControl
								label={ __(
									'Card Background',
									'elementary-gallery'
								) }
								value={ cardBgColor }
								defaultValue="transparent"
								palettes={ editorColorPalettes }
								onChange={ ( value ) =>
									setAttributes( { cardBgColor: value } )
								}
							/>
							<ThemeColorControl
								label={ __(
									'Card Border Color',
									'elementary-gallery'
								) }
								value={ cardBorderColor }
								defaultValue="transparent"
								palettes={ editorColorPalettes }
								onChange={ ( value ) =>
									setAttributes( { cardBorderColor: value } )
								}
							/>
						</div>
					) : (
						<div className="efc-color-group">
							<ThemeColorControl
								label={ __(
									'Hover Border Color',
									'elementary-gallery'
								) }
								value={
									cardBorderHoverColor || cardBorderColor
								}
								defaultValue="transparent"
								palettes={ editorColorPalettes }
								onChange={ ( value ) =>
									setAttributes( {
										cardBorderHoverColor: value,
									} )
								}
							/>
						</div>
					) }
				</PanelBody>

				{ showTitle && (
					<PanelBody
						title={ __( 'Title Style', 'elementary-gallery' ) }
						initialOpen={ true }
					>
						<SelectControl
							label={ __( 'Alignment', 'elementary-gallery' ) }
							value={ titleAlign || 'center' }
							options={ TITLE_ALIGN_OPTIONS }
							onChange={ ( value ) =>
								setAttributes( { titleAlign: value } )
							}
						/>
						<RangeControl
							label={ __(
								'Font Size (px)',
								'elementary-gallery'
							) }
							value={ titleFontSize ?? 16 }
							onChange={ ( value ) =>
								setAttributes( { titleFontSize: value ?? 16 } )
							}
							min={ 11 }
							max={ 36 }
							step={ 1 }
						/>
						<SelectControl
							label={ __( 'Font Weight', 'elementary-gallery' ) }
							value={ titleFontWeight || '500' }
							options={ TITLE_WEIGHT_OPTIONS }
							onChange={ ( value ) =>
								setAttributes( { titleFontWeight: value } )
							}
						/>
						<RangeControl
							label={ __( 'Top Spacing', 'elementary-gallery' ) }
							value={ titleSpacingTop ?? 16 }
							onChange={ ( value ) =>
								setAttributes( {
									titleSpacingTop: value ?? 16,
								} )
							}
							min={ 0 }
							max={ 48 }
							step={ 1 }
						/>
						<RangeControl
							label={ __(
								'Bottom Spacing',
								'elementary-gallery'
							) }
							value={ titleSpacingBottom ?? 4 }
							onChange={ ( value ) =>
								setAttributes( {
									titleSpacingBottom: value ?? 4,
								} )
							}
							min={ 0 }
							max={ 48 }
							step={ 1 }
						/>
						<div className="efc-color-group">
							<ThemeColorControl
								label={ __(
									'Text Color',
									'elementary-gallery'
								) }
								value={ titleColor }
								defaultValue="#374151"
								palettes={ editorColorPalettes }
								onChange={ ( value ) =>
									setAttributes( { titleColor: value } )
								}
							/>
							<ThemeColorControl
								label={ __(
									'Hover Text Color',
									'elementary-gallery'
								) }
								value={ titleHoverColor || titleColor }
								defaultValue="#374151"
								palettes={ editorColorPalettes }
								onChange={ ( value ) =>
									setAttributes( { titleHoverColor: value } )
								}
							/>
						</div>
					</PanelBody>
				) }

				{ ! isGalleryMode && (
					<>
						<PanelBody
							title={ __(
								'Arrows Style',
								'elementary-gallery'
							) }
							initialOpen={ false }
						>
							<RangeControl
								label={
									<ResponsiveLabel
										label={ __(
											'Arrow Button Size',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ getResponsiveValue( 'arrowButtonSize' ) }
								onChange={ ( value ) =>
									setResponsiveValue(
										'arrowButtonSize',
										value
									)
								}
								min={ 24 }
								max={ 72 }
								step={ 1 }
							/>
							<RangeControl
								label={
									<ResponsiveLabel
										label={ __(
											'Arrow Icon Size',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ getResponsiveValue( 'arrowIconSize' ) }
								onChange={ ( value ) =>
									setResponsiveValue(
										'arrowIconSize',
										value
									)
								}
								min={ 12 }
								max={ 40 }
								step={ 1 }
							/>
							<RangeControl
								label={ __(
									'Arrow Icon Stroke Width',
									'elementary-gallery'
								) }
								value={ effectiveStrokeWidth }
								onChange={ ( value ) =>
									setAttributes( {
										arrowIconStrokeWidth: value ?? 2,
									} )
								}
								min={ 0.5 }
								max={ 4 }
								step={ 0.25 }
							/>
							<RangeControl
								label={
									<ResponsiveLabel
										label={ __(
											'Arrow Edge Offset',
											'elementary-gallery'
										) }
										activeDevice={ activeDevice }
										onSelectDevice={ setPreviewDevice }
									/>
								}
								value={ getResponsiveValue( 'arrowEdgeOffset' ) }
								onChange={ ( value ) =>
									setResponsiveValue(
										'arrowEdgeOffset',
										value
									)
								}
								min={ 0 }
								max={ 48 }
								step={ 1 }
							/>
							<div className="efc-state-tabs">
								<div
									role="group"
									className="components-button-group"
									aria-label={ __(
										'Arrow color state',
										'elementary-gallery'
									) }
								>
									<Button
										variant={
											arrowColorTab === 'normal'
												? 'primary'
												: 'secondary'
										}
										aria-pressed={
											arrowColorTab === 'normal'
										}
										onClick={ () =>
											setArrowColorTab( 'normal' )
										}
									>
										{ __(
											'Normal',
											'elementary-gallery'
										) }
									</Button>
									<Button
										variant={
											arrowColorTab === 'hover'
												? 'primary'
												: 'secondary'
										}
										aria-pressed={
											arrowColorTab === 'hover'
										}
										onClick={ () =>
											setArrowColorTab( 'hover' )
										}
									>
										{ __(
											'Hover',
											'elementary-gallery'
										) }
									</Button>
								</div>
							</div>
							{ arrowColorTab === 'normal' ? (
								<div className="efc-color-group">
									<ThemeColorControl
										label={ __(
											'Icon Color',
											'elementary-gallery'
										) }
										value={ arrowIconColor }
										defaultValue="#111111"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowIconColor: value,
											} )
										}
									/>
									<ThemeColorControl
										label={ __(
											'Background Color',
											'elementary-gallery'
										) }
										value={ arrowBgColor }
										defaultValue="#FFFFFF"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowBgColor: value,
											} )
										}
									/>
									<ThemeColorControl
										label={ __(
											'Border Color',
											'elementary-gallery'
										) }
										value={ arrowBorderColor }
										defaultValue="#E5E7EB"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowBorderColor: value,
											} )
										}
									/>
								</div>
							) : (
								<div className="efc-color-group">
									<ThemeColorControl
										label={ __(
											'Icon Color',
											'elementary-gallery'
										) }
										value={ arrowIconHoverColor }
										defaultValue="#FFFFFF"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowIconHoverColor: value,
											} )
										}
									/>
									<ThemeColorControl
										label={ __(
											'Background Color',
											'elementary-gallery'
										) }
										value={ arrowBgHoverColor }
										defaultValue="#111111"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowBgHoverColor: value,
											} )
										}
									/>
									<ThemeColorControl
										label={ __(
											'Border Color',
											'elementary-gallery'
										) }
										value={ arrowBorderHoverColor }
										defaultValue="#111111"
										palettes={ editorColorPalettes }
										onChange={ ( value ) =>
											setAttributes( {
												arrowBorderHoverColor: value,
											} )
										}
									/>
								</div>
							) }
							<RangeControl
								label={ __(
									'Border Width',
									'elementary-gallery'
								) }
								value={ arrowBorderWidth }
								onChange={ ( value ) =>
									setAttributes( { arrowBorderWidth: value } )
								}
								min={ 0 }
								max={ 6 }
								step={ 1 }
							/>
							<RangeControl
								label={ __(
									'Border Radius',
									'elementary-gallery'
								) }
								value={ arrowBorderRadius }
								onChange={ ( value ) =>
									setAttributes( {
										arrowBorderRadius: value,
									} )
								}
								min={ 0 }
								max={ 50 }
								step={ 1 }
							/>
						</PanelBody>

						<PanelBody
							title={ __(
								'Pagination Dots Style',
								'elementary-gallery'
							) }
							initialOpen={ false }
						>
							<RangeControl
								label={ __(
									'Dot Size',
									'elementary-gallery'
								) }
								value={ dotSize }
								onChange={ ( value ) =>
									setAttributes( { dotSize: value } )
								}
								min={ 4 }
								max={ 20 }
								step={ 1 }
							/>
							<RangeControl
								label={ __(
									'Dot Spacing',
									'elementary-gallery'
								) }
								value={ dotSpacing }
								onChange={ ( value ) =>
									setAttributes( { dotSpacing: value } )
								}
								min={ 2 }
								max={ 24 }
								step={ 1 }
							/>
							<RangeControl
								label={ __(
									'Top Spacing',
									'elementary-gallery'
								) }
								value={ dotTopSpacing }
								onChange={ ( value ) =>
									setAttributes( { dotTopSpacing: value } )
								}
								min={ 0 }
								max={ 48 }
								step={ 1 }
							/>
							<div className="efc-color-group">
								<ThemeColorControl
									label={ __(
										'Inactive Color',
										'elementary-gallery'
									) }
									value={ dotInactiveColor }
									defaultValue="#D1D5DB"
									palettes={ editorColorPalettes }
									onChange={ ( value ) =>
										setAttributes( {
											dotInactiveColor: value,
										} )
									}
								/>
								<ThemeColorControl
									label={ __(
										'Active Color',
										'elementary-gallery'
									) }
									value={ dotActiveColor }
									defaultValue="#111111"
									palettes={ editorColorPalettes }
									onChange={ ( value ) =>
										setAttributes( {
											dotActiveColor: value,
										} )
									}
								/>
							</div>
						</PanelBody>
					</>
				) }
			</InspectorControls>

			{ /* Live Block Canvas */ }
			<div { ...blockProps }>
				{ imageCount === 0 ? (
					isFromPage ? (
						<Notice
							status={ sourceNotice?.status || 'info' }
							isDismissible={ false }
							className="efc-source-notice"
						>
							{ sourceNotice?.message ||
								__(
									'No images available from the selected page.',
									'elementary-gallery'
								) }
						</Notice>
					) : (
						<MediaPlaceholder
							onSelect={ handleSelectGallery }
							allowedTypes={ [ 'image' ] }
							multiple
							labels={ {
								title: __(
									'Elementary Gallery',
									'elementary-gallery'
								),
								instructions: __(
									'Select images from the Media Library to create your responsive gallery.',
									'elementary-gallery'
								),
							} }
						/>
					)
				) : isGalleryMode ? (
					<div className="efc-gallery-shell">
						<div className="efc-gallery-track">
							{ displayedImages.map( ( img, index ) => (
								<div
									key={ `${ img.id || 'item' }-${ index }` }
									className="efc-gallery-item"
								>
									{ renderCardContent(
										img,
										index,
										mediaMap[ img.id ]
									) }
								</div>
							) ) }
						</div>
					</div>
				) : (
					<div className="efc-carousel-shell">
						<div className="efc-carousel-stage">
							<div className="efc-carousel-viewport">
								<div className="efc-editor-track">
									{ displayedImages.map( ( img, index ) => (
										<div
											key={ `${ img.id || 'item' }-${ index }` }
											className="efc-slide"
										>
											{ renderCardContent(
												img,
												index,
												mediaMap[ img.id ]
											) }
										</div>
									) ) }
								</div>
							</div>
							{ effectiveArrowsActive && (
								<>
									<button
										type="button"
										className="efc-arrow efc-arrow--prev"
										onClick={ handlePrevSlide }
										aria-label={ __(
											'Previous slide',
											'elementary-gallery'
										) }
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											xmlns="http://www.w3.org/2000/svg"
											aria-hidden="true"
										>
											<path
												d="M15 18L9 12L15 6"
												stroke="currentColor"
												strokeWidth={
													effectiveStrokeWidth
												}
												strokeLinecap="round"
												strokeLinejoin="round"
											/>
										</svg>
									</button>
									<button
										type="button"
										className="efc-arrow efc-arrow--next"
										onClick={ handleNextSlide }
										aria-label={ __(
											'Next slide',
											'elementary-gallery'
										) }
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											xmlns="http://www.w3.org/2000/svg"
											aria-hidden="true"
										>
											<path
												d="M9 6L15 12L9 18"
												stroke="currentColor"
												strokeWidth={
													effectiveStrokeWidth
												}
												strokeLinecap="round"
												strokeLinejoin="round"
											/>
										</svg>
									</button>
								</>
							) }
						</div>
						{ effectiveDotsActive && pageSnapIndices.length > 1 && (
							<div
								className="efc-pagination"
								role="tablist"
								aria-label={ __(
									'Carousel pagination',
									'elementary-gallery'
								) }
							>
								{ pageSnapIndices.map(
									( snapIdx, bulletIndex ) => {
										const isActive =
											previewIndex === snapIdx;
										return (
											<button
												key={ snapIdx }
												type="button"
												className={ `efc-dot${
													isActive ? ' is-active' : ''
												}` }
												onClick={ () =>
													setPreviewIndex( snapIdx )
												}
												aria-label={ sprintf(
													/* translators: %d: Slide group number. */
													__(
														'Go to slide %d',
														'elementary-gallery'
													),
													bulletIndex + 1
												) }
												aria-selected={ isActive }
											/>
										);
									}
								) }
							</div>
						) }
					</div>
				) }
			</div>
		</>
	);
}