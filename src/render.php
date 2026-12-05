<?php
/**
 * Server-side dynamic renderer for Elementary FSE Carousel (v2.2.0).
 * Supports Carousel & Static Gallery (Mosaic/Grid + Conditional Lightbox) modes,
 * Card frames, Below-image Titles, Item Links, and From Page + Anchor sourcing.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Block default content.
 * @var WP_Block $block      Block instance.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'elementary_gallery_normalize_anchor' ) ) {
	/**
	 * Normalizes an HTML anchor string by stripping leading '#' and whitespace.
	 *
	 * @param string $raw_anchor Raw anchor input.
	 * @return string Normalized anchor.
	 */
	function elementary_gallery_normalize_anchor( string $raw_anchor ): string {
		return trim( ltrim( trim( $raw_anchor ), '#' ) );
	}
}

if ( ! function_exists( 'elementary_gallery_extract_block_anchor' ) ) {
	/**
	 * Extracts the HTML anchor from a parsed Gutenberg block.
	 * Checks attrs.anchor first, then falls back to id="..." in innerHTML.
	 *
	 * @param array $parsed_block Parsed block array from parse_blocks().
	 * @return string Normalized anchor string or empty string.
	 */
	function elementary_gallery_extract_block_anchor( array $parsed_block ): string {
		if ( ! empty( $parsed_block['attrs']['anchor'] ) && is_string( $parsed_block['attrs']['anchor'] ) ) {
			return elementary_gallery_normalize_anchor( $parsed_block['attrs']['anchor'] );
		}

		if ( ! empty( $parsed_block['innerHTML'] ) && is_string( $parsed_block['innerHTML'] ) ) {
			if ( preg_match( '/\bid=(["\'])([^"\']+)\1/i', $parsed_block['innerHTML'], $matches ) ) {
				return elementary_gallery_normalize_anchor( $matches[2] );
			}
		}

		return '';
	}
}

if ( ! function_exists( 'elementary_gallery_collect_images_from_blocks' ) ) {
	/**
	 * Recursively traverses parsed blocks (including nested containers and core/block synced patterns)
	 * to collect manual gallery images from elementary/fse-carousel blocks.
	 *
	 * @param array  $blocks           Array of parsed blocks.
	 * @param string $target_anchor    Optional normalized HTML anchor filter.
	 * @param array  $visited_post_ids Visited post/pattern IDs to prevent infinite recursion.
	 * @param array  $collected        Reference list of deduplicated image items.
	 * @param array  $seen_keys        Reference map of seen attachment IDs / URLs.
	 */
	function elementary_gallery_collect_images_from_blocks(
		array $blocks,
		string $target_anchor,
		array &$visited_post_ids,
		array &$collected,
		array &$seen_keys
	): void {
		foreach ( $blocks as $parsed_block ) {
			if ( ! is_array( $parsed_block ) ) {
				continue;
			}

			$block_name = $parsed_block['blockName'] ?? '';

			// Inspect matching Elementary FSE Carousel blocks with manual image source only.
			if ( 'elementary/fse-carousel' === $block_name ) {
				$attrs      = isset( $parsed_block['attrs'] ) && is_array( $parsed_block['attrs'] ) ? $parsed_block['attrs'] : array();
				$img_source = isset( $attrs['imageSource'] ) ? (string) $attrs['imageSource'] : 'manual';

				if ( 'manual' === $img_source ) {
					$anchor_matches = true;
					if ( '' !== $target_anchor ) {
						$block_anchor   = elementary_gallery_extract_block_anchor( $parsed_block );
						$anchor_matches = ( '' !== $block_anchor && $block_anchor === $target_anchor );
					}

					if ( $anchor_matches && ! empty( $attrs['images'] ) && is_array( $attrs['images'] ) ) {
						foreach ( $attrs['images'] as $img_item ) {
							if ( ! is_array( $img_item ) ) {
								continue;
							}
							$att_id  = isset( $img_item['id'] ) ? absint( $img_item['id'] ) : 0;
							$att_url = isset( $img_item['url'] ) && is_string( $img_item['url'] ) ? trim( $img_item['url'] ) : '';

							if ( $att_id > 0 ) {
								$dedupe_key = 'id:' . $att_id;
							} elseif ( '' !== $att_url ) {
								$dedupe_key = 'url:' . $att_url;
							} else {
								continue;
							}

							if ( ! isset( $seen_keys[ $dedupe_key ] ) ) {
								$seen_keys[ $dedupe_key ] = true;
								$collected[]              = $img_item;
							}
						}
					}
				}
			}

			// Follow Reusable Blocks / Synced Patterns (core/block) safely.
			if ( 'core/block' === $block_name && ! empty( $parsed_block['attrs']['ref'] ) ) {
				$pattern_id = absint( $parsed_block['attrs']['ref'] );
				if ( $pattern_id > 0 && ! isset( $visited_post_ids[ $pattern_id ] ) ) {
					$visited_post_ids[ $pattern_id ] = true;
					$pattern_post                    = get_post( $pattern_id );
					if (
						$pattern_post instanceof WP_Post &&
						'wp_block' === $pattern_post->post_type &&
						'publish' === $pattern_post->post_status &&
						empty( $pattern_post->post_password )
					) {
						$pattern_blocks = parse_blocks( $pattern_post->post_content );
						elementary_gallery_collect_images_from_blocks(
							$pattern_blocks,
							$target_anchor,
							$visited_post_ids,
							$collected,
							$seen_keys
						);
					}
				}
			}

			// Traverse nested innerBlocks (Group, Columns, Spectra Container, etc.).
			if ( ! empty( $parsed_block['innerBlocks'] ) && is_array( $parsed_block['innerBlocks'] ) ) {
				elementary_gallery_collect_images_from_blocks(
					$parsed_block['innerBlocks'],
					$target_anchor,
					$visited_post_ids,
					$collected,
					$seen_keys
				);
			}
		}
	}
}

if ( ! function_exists( 'elementary_gallery_resolve_from_page_images' ) ) {
	/**
	 * Resolves manual gallery images from a target WordPress Page ID and optional HTML anchor.
	 *
	 * @param int    $source_page_id Target page ID.
	 * @param string $source_anchor  Optional HTML anchor.
	 * @return array Resolved deduplicated raw image array.
	 */
	function elementary_gallery_resolve_from_page_images( int $source_page_id, string $source_anchor ): array {
		if ( $source_page_id <= 0 ) {
			return array();
		}

		$current_post_id  = get_the_ID();
		$visited_post_ids = array();
		if ( is_int( $current_post_id ) && $current_post_id > 0 ) {
			$visited_post_ids[ $current_post_id ] = true;
		}

		// Allow reading another block on the same page, while preventing pattern/post loops.
		$visited_post_ids[ $source_page_id ] = true;

		$target_post = get_post( $source_page_id );
		if (
			! ( $target_post instanceof WP_Post ) ||
			! is_post_type_viewable( $target_post->post_type ) ||
			'publish' !== $target_post->post_status ||
			! empty( $target_post->post_password ) ||
			'' === trim( $target_post->post_content )
		) {
			return array();
		}

		$normalized_anchor = elementary_gallery_normalize_anchor( $source_anchor );
		$parsed_blocks     = parse_blocks( $target_post->post_content );
		$collected         = array();
		$seen_keys         = array();

		elementary_gallery_collect_images_from_blocks(
			$parsed_blocks,
			$normalized_anchor,
			$visited_post_ids,
			$collected,
			$seen_keys
		);

		return $collected;
	}
}

if ( ! function_exists( 'elementary_gallery_sanitize_color' ) ) {
	/**
	 * Strictly validates a CSS color value before injecting into inline custom properties.
	 * Prevents CSS declaration injection via crafted block attributes.
	 *
	 * @param mixed  $raw_color Raw color attribute value.
	 * @param string $fallback  Safe default CSS color value.
	 * @return string Validated CSS color or fallback.
	 */
	function elementary_gallery_sanitize_color( $raw_color, string $fallback ): string {
		if ( ! is_string( $raw_color ) ) {
			return $fallback;
		}

		$candidate = trim( $raw_color );
		if ( '' === $candidate ) {
			return $fallback;
		}

		// 1. Safe CSS color keywords.
		$lower = strtolower( $candidate );
		if ( in_array( $lower, array( 'transparent', 'currentcolor', 'inherit' ), true ) ) {
			return ( 'currentcolor' === $lower ) ? 'currentColor' : $lower;
		}

		// 2. Standard 3-digit or 6-digit hex colors (#fff, #ffffff).
		$hex = sanitize_hex_color( $candidate );
		if ( is_string( $hex ) && '' !== $hex ) {
			return $hex;
		}

		// 3. 4-digit or 8-digit alpha hex colors (#ffff, #ffffff80).
		if ( preg_match( '/^#(?:[0-9a-fA-F]{4}|[0-9a-fA-F]{8})$/D', $candidate ) ) {
			return $candidate;
		}

		// 4. Functional rgb()/rgba() and hsl()/hsla() (comma or modern space/slash syntax).
		$rgb_comma = '/^rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/iD';
		$rgb_space = '/^rgba?\(\s*\d{1,3}%?\s+\d{1,3}%?\s+\d{1,3}%?(?:\s*\/\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/iD';
		$hsl_comma = '/^hsla?\(\s*\d{1,3}(?:\.\d+)?(?:deg|rad|grad|turn)?\s*,\s*\d{1,3}(?:\.\d+)?%\s*,\s*\d{1,3}(?:\.\d+)?%(?:\s*,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/iD';
		$hsl_space = '/^hsla?\(\s*\d{1,3}(?:\.\d+)?(?:deg|rad|grad|turn)?\s+\d{1,3}(?:\.\d+)?%\s+\d{1,3}(?:\.\d+)?%(?:\s*\/\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/iD';

		if (
			preg_match( $rgb_comma, $candidate ) ||
			preg_match( $rgb_space, $candidate ) ||
			preg_match( $hsl_comma, $candidate ) ||
			preg_match( $hsl_space, $candidate )
		) {
			return $candidate;
		}

		// 5. WordPress / FSE theme custom property references: var(--wp--preset--color--slug).
		if ( preg_match( '/^var\(\s*--[a-zA-Z0-9_-]+\s*\)$/D', $candidate ) ) {
			return $candidate;
		}

		return $fallback;
	}
}

if ( ! function_exists( 'elementary_gallery_render_block_template' ) ) {
	/**
	 * Renders the Elementary Gallery block markup inside an isolated function scope
	 * so template variables never pollute the global namespace.
	 *
	 * @param array $attributes Block attributes array.
	 */
	function elementary_gallery_render_block_template( array $attributes ): void {
		$display_mode = ( isset( $attributes['displayMode'] ) && 'gallery' === $attributes['displayMode'] ) ? 'gallery' : 'carousel';
		$image_source = ( isset( $attributes['imageSource'] ) && 'from_page' === $attributes['imageSource'] ) ? 'from_page' : 'manual';

		$show_title            = ! empty( $attributes['showTitle'] );
		$enable_item_links     = ! empty( $attributes['enableItemLinks'] );
		$open_links_new_tab    = ! empty( $attributes['openLinksInNewTab'] );
		$enable_lightbox       = ( 'gallery' === $display_mode ) && ! empty( $attributes['enableLightbox'] ) && ! $enable_item_links;
		$show_lightbox_counter = ! isset( $attributes['showLightboxCounter'] ) || ! empty( $attributes['showLightboxCounter'] );

		$shuffle_on_init = false;

		if ( 'from_page' === $image_source ) {
			$source_page_id = isset( $attributes['sourcePageId'] ) ? absint( $attributes['sourcePageId'] ) : 0;
			$source_anchor  = isset( $attributes['sourceAnchor'] ) && is_string( $attributes['sourceAnchor'] ) ? $attributes['sourceAnchor'] : '';
			$item_limit     = isset( $attributes['itemLimit'] ) ? max( 0, min( 200, absint( $attributes['itemLimit'] ) ) ) : 20;
			$item_order     = isset( $attributes['itemOrder'] ) && in_array( $attributes['itemOrder'], array( 'random', 'original', 'reverse' ), true )
				? $attributes['itemOrder']
				: 'random';

			$raw_images = elementary_gallery_resolve_from_page_images( $source_page_id, $source_anchor );

			if ( ! empty( $raw_images ) ) {
				if ( 'reverse' === $item_order ) {
					$raw_images = array_reverse( $raw_images );
				} elseif ( 'random' === $item_order ) {
					shuffle( $raw_images );
					if ( 'carousel' === $display_mode ) {
						$shuffle_on_init = true;
					}
				}

				if ( $item_limit > 0 && count( $raw_images ) > $item_limit ) {
					$raw_images = array_slice( $raw_images, 0, $item_limit );
				}
			}
		} else {
			$raw_images = isset( $attributes['images'] ) && is_array( $attributes['images'] ) ? $attributes['images'] : array();
		}

		// Graceful degradation: output nothing on the frontend when no images resolve.
		if ( empty( $raw_images ) ) {
			return;
		}

		$image_size = ! empty( $attributes['imageSize'] ) ? sanitize_key( $attributes['imageSize'] ) : 'large';
		$object_fit = ( isset( $attributes['objectFit'] ) && 'contain' === $attributes['objectFit'] ) ? 'contain' : 'cover';

		// Responsive aspect ratios with backward-compatible fallback to v1.1.0 single aspectRatio.
		$allowed_ratios      = array( 'original', '2:3', '3:4', '4:5', '1:1', '4:3', '3:2', '16:9' );
		$legacy_aspect_ratio = ( ! empty( $attributes['aspectRatio'] ) && in_array( $attributes['aspectRatio'], $allowed_ratios, true ) )
			? $attributes['aspectRatio']
			: 'original';

		$resolve_device_ratio = static function ( $raw_val ) use ( $allowed_ratios, $legacy_aspect_ratio ): string {
			if ( is_string( $raw_val ) && '' !== $raw_val && in_array( $raw_val, $allowed_ratios, true ) ) {
				return $raw_val;
			}
			return $legacy_aspect_ratio;
		};

		$ratio_desktop = $resolve_device_ratio( $attributes['aspectRatioDesktop'] ?? '' );
		$ratio_tablet  = $resolve_device_ratio( $attributes['aspectRatioTablet'] ?? '' );
		$ratio_mobile  = $resolve_device_ratio( $attributes['aspectRatioMobile'] ?? '' );

		$ratio_to_css = static function ( string $ratio ): string {
			return ( 'original' !== $ratio ) ? str_replace( ':', ' / ', $ratio ) : 'auto';
		};

		// Build valid card markup directly from WordPress Media Library metadata.
		$item_markups = array();
		$valid_index  = 0;

		foreach ( $raw_images as $item ) {
			if ( ! is_array( $item ) ) {
				continue;
			}
			$attachment_id = isset( $item['id'] ) ? absint( $item['id'] ) : 0;
			$img_html      = '';
			$full_url      = '';
			$resolved_alt  = '';

			if ( $attachment_id > 0 ) {
				$img_html = wp_get_attachment_image(
					$attachment_id,
					$image_size,
					false,
					array(
						'class'     => 'efc-card__image',
						'draggable' => 'false',
						'loading'   => 'lazy',
						'decoding'  => 'async',
					)
				);

				if ( $enable_lightbox && '' !== $img_html ) {
					$full_url     = (string) wp_get_attachment_image_url( $attachment_id, 'full' );
					$meta_alt     = get_post_meta( $attachment_id, '_wp_attachment_image_alt', true );
					$resolved_alt = is_string( $meta_alt ) ? trim( $meta_alt ) : '';
				}
			}

			// Fallback to stored URL if the attachment record is unavailable.
			if ( '' === $img_html && ! empty( $item['url'] ) ) {
				$fallback_url = esc_url( $item['url'] );
				$fallback_alt = isset( $item['alt'] ) && is_string( $item['alt'] ) ? $item['alt'] : '';
				if ( '' !== $fallback_url ) {
					$img_html     = sprintf(
						'<img src="%s" alt="%s" class="efc-card__image" draggable="false" loading="lazy" decoding="async" />',
						$fallback_url,
						esc_attr( $fallback_alt )
					);
					$full_url     = $fallback_url;
					$resolved_alt = trim( $fallback_alt );
				}
			}

			if ( '' !== $img_html ) {
				$valid_index++;

				$card_inner = '<div class="efc-card__media">' . $img_html . '</div>';

				if ( $show_title ) {
					$has_custom_title = array_key_exists( 'title', $item );
					$item_title       = $has_custom_title && is_string( $item['title'] ) ? trim( $item['title'] ) : '';

					if ( ! $has_custom_title && $attachment_id > 0 ) {
						$item_title = trim( (string) get_the_title( $attachment_id ) );
					}

					if ( '' !== $item_title ) {
						$card_inner .= '<div class="efc-card__title">' . esc_html( $item_title ) . '</div>';
					}
				}

				$item_link = '';
				if ( $enable_item_links && ! empty( $item['linkUrl'] ) && is_string( $item['linkUrl'] ) ) {
					$item_link = esc_url( trim( $item['linkUrl'] ) );
				}

				$link_attrs = '';
				if ( '' !== $item_link && $open_links_new_tab ) {
					$link_attrs = ' target="_blank" rel="noopener noreferrer"';
				}

				if ( 'gallery' === $display_mode ) {
					if ( '' !== $item_link ) {
						$item_markups[] = sprintf(
							'<div class="efc-gallery-item"><a href="%s" class="efc-card efc-card--link"%s>%s</a></div>',
							$item_link,
							$link_attrs,
							$card_inner
						);
					} elseif ( $enable_lightbox ) {
						if ( '' === $full_url && ! empty( $item['url'] ) ) {
							$full_url = esc_url( $item['url'] );
						}
						if ( '' === $resolved_alt && ! empty( $item['alt'] ) && is_string( $item['alt'] ) ) {
							$resolved_alt = trim( $item['alt'] );
						}
						$aria_label = ( '' !== $resolved_alt )
							? sprintf(
								/* translators: %s: image alt text. */
								__( 'Open image in fullscreen: %s', 'elementary-gallery' ),
								$resolved_alt
							)
							: sprintf(
								/* translators: %d: image position number. */
								__( 'Open image %d in fullscreen', 'elementary-gallery' ),
								$valid_index
							);

						$item_markups[] = sprintf(
							'<div class="efc-gallery-item"><button type="button" class="efc-card efc-lightbox-trigger" data-efc-full-src="%s" data-efc-alt="%s" aria-label="%s">%s</button></div>',
							esc_url( $full_url ),
							esc_attr( $resolved_alt ),
							esc_attr( $aria_label ),
							$card_inner
						);
					} else {
						$item_markups[] = '<div class="efc-gallery-item"><div class="efc-card">' . $card_inner . '</div></div>';
					}
				} else {
					if ( '' !== $item_link ) {
						$item_markups[] = sprintf(
							'<div class="efc-slide swiper-slide"><a href="%s" class="efc-card efc-card--link"%s>%s</a></div>',
							$item_link,
							$link_attrs,
							$card_inner
						);
					} else {
						$item_markups[] = '<div class="efc-slide swiper-slide"><div class="efc-card">' . $card_inner . '</div></div>';
					}
				}
			}
		}

		$total_items = count( $item_markups );
		if ( 0 === $total_items ) {
			return;
		}

		// Shared responsive spacing, columns, and visual settings.
		$cols_desktop = max( 1, min( 8, absint( $attributes['columnsDesktop'] ?? 4 ) ) );
		$cols_tablet  = max( 1, min( 8, absint( $attributes['columnsTablet'] ?? 2 ) ) );
		$cols_mobile  = max( 1, min( 8, absint( $attributes['columnsMobile'] ?? 1 ) ) );

		$gap_desktop = max( 0, min( 80, absint( $attributes['slideGapDesktop'] ?? 24 ) ) );
		$gap_tablet  = max( 0, min( 80, absint( $attributes['slideGapTablet'] ?? 16 ) ) );
		$gap_mobile  = max( 0, min( 80, absint( $attributes['slideGapMobile'] ?? 12 ) ) );

		$enable_hover_zoom   = ! empty( $attributes['enableHoverZoom'] );
		$zoom_scale          = max( 1.01, min( 1.30, floatval( $attributes['zoomScale'] ?? 1.05 ) ) );
		$zoom_scale_css      = number_format( $zoom_scale, 2, '.', '' );
		$zoom_duration       = max( 100, min( 1000, absint( $attributes['zoomDuration'] ?? 300 ) ) ) ;
		$image_border_radius = max( 0, min( 64, absint( $attributes['imageBorderRadius'] ?? 8 ) ) );
		$enable_image_shadow = ! empty( $attributes['enableImageShadow'] );

		$card_padding            = max( 0, min( 48, absint( $attributes['cardPadding'] ?? 0 ) ) );
		$card_bg_color           = elementary_gallery_sanitize_color( $attributes['cardBgColor'] ?? null, 'transparent' );
		$card_border_color       = elementary_gallery_sanitize_color( $attributes['cardBorderColor'] ?? null, 'transparent' );
		$card_border_hover_color = elementary_gallery_sanitize_color( $attributes['cardBorderHoverColor'] ?? null, $card_border_color );
		$card_border_width       = max( 0, min( 8, absint( $attributes['cardBorderWidth'] ?? 0 ) ) );
		$card_border_radius      = max( 0, min( 64, absint( $attributes['cardBorderRadius'] ?? 12 ) ) );

		$title_align          = in_array( $attributes['titleAlign'] ?? 'center', array( 'left', 'center', 'right' ), true ) ? $attributes['titleAlign'] : 'center';
		$title_font_size      = max( 10, min( 40, absint( $attributes['titleFontSize'] ?? 16 ) ) );
		$title_font_weight    = in_array( $attributes['titleFontWeight'] ?? '500', array( '400', '500', '600', '700' ), true ) ? $attributes['titleFontWeight'] : '500';
		$title_color          = elementary_gallery_sanitize_color( $attributes['titleColor'] ?? null, '#374151' );
		$title_hover_color    = elementary_gallery_sanitize_color( $attributes['titleHoverColor'] ?? null, $title_color );
		$title_spacing_top    = max( 0, min( 48, absint( $attributes['titleSpacingTop'] ?? 16 ) ) );
		$title_spacing_bottom = max( 0, min( 48, absint( $attributes['titleSpacingBottom'] ?? 4 ) ) );

		$classes = array(
			'efc-carousel-root',
			'efc-mode-' . $display_mode,
			( 'original' === $ratio_desktop ) ? 'efc-ratio-mosaic-desktop' : 'efc-ratio-fixed-desktop',
			( 'original' === $ratio_tablet ) ? 'efc-ratio-mosaic-tablet' : 'efc-ratio-fixed-tablet',
			( 'original' === $ratio_mobile ) ? 'efc-ratio-mosaic-mobile' : 'efc-ratio-fixed-mobile',
		);

		if ( $enable_hover_zoom ) {
			$classes[] = 'efc-has-hover-zoom';
		}
		if ( $enable_lightbox ) {
			$classes[] = 'efc-has-lightbox';
		}
		if ( $enable_image_shadow ) {
			$classes[] = 'efc-has-image-shadow';
		}

		$style_vars = array(
			'--efc-cols-desktop'            => (string) $cols_desktop,
			'--efc-cols-tablet'             => (string) $cols_tablet,
			'--efc-cols-mobile'             => (string) $cols_mobile,
			'--efc-gap-desktop'             => $gap_desktop . 'px',
			'--efc-gap-tablet'              => $gap_tablet . 'px',
			'--efc-gap-mobile'              => $gap_mobile . 'px',
			'--efc-aspect-ratio-desktop'    => $ratio_to_css( $ratio_desktop ),
			'--efc-aspect-ratio-tablet'     => $ratio_to_css( $ratio_tablet ),
			'--efc-aspect-ratio-mobile'     => $ratio_to_css( $ratio_mobile ),
			'--efc-image-radius'            => $image_border_radius . 'px',
			'--efc-card-padding'            => $card_padding . 'px',
			'--efc-card-bg'                 => $card_bg_color,
			'--efc-card-border-color'       => $card_border_color,
			'--efc-card-border-hover-color' => $card_border_hover_color,
			'--efc-card-border-width'       => $card_border_width . 'px',
			'--efc-card-radius'             => $card_border_radius . 'px',
			'--efc-title-align'             => $title_align,
			'--efc-title-size'              => $title_font_size . 'px',
			'--efc-title-weight'            => $title_font_weight,
			'--efc-title-color'             => $title_color,
			'--efc-title-hover-color'       => $title_hover_color,
			'--efc-title-spacing-top'       => $title_spacing_top . 'px',
			'--efc-title-spacing-bottom'    => $title_spacing_bottom . 'px',
			'--efc-object-fit'              => $object_fit,
			'--efc-zoom-scale'              => $zoom_scale_css,
			'--efc-zoom-duration'           => $zoom_duration . 'ms',
		);

		// Gallery Mode Output Path (Zero-JS when Lightbox is off; ~3 KB standalone Lightbox when enabled).
		if ( 'gallery' === $display_mode ) {
			if ( $enable_lightbox ) {
				wp_enqueue_script( 'elementary-gallery-lightbox-script' );
			}

			$inline_style = '';
			foreach ( $style_vars as $prop => $val ) {
				$inline_style .= $prop . ':' . $val . ';';
			}

			$gallery_wrapper_args = array(
				'class'      => implode( ' ', $classes ),
				'style'      => $inline_style,
				'role'       => 'region',
				'aria-label' => __( 'Image gallery', 'elementary-gallery' ),
			);

			if ( $enable_lightbox ) {
				$gallery_wrapper_args['data-efc-lightbox']         = 'true';
				$gallery_wrapper_args['data-efc-lightbox-counter'] = $show_lightbox_counter ? 'true' : 'false';
			}

			$wrapper_attributes = get_block_wrapper_attributes( $gallery_wrapper_args );
			?>
			<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
				<div class="efc-gallery-shell">
					<div class="efc-gallery-track">
						<?php echo implode( '', $item_markups ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</div>
				</div>
			</div>
			<?php
			return;
		}

		// Carousel Mode Path — Conditionally enqueue Swiper assets only when Carousel mode renders.
		wp_enqueue_style( 'elementary-gallery-view-style' );
		wp_enqueue_script( 'elementary-gallery-view-script' );

		$spv_desktop = max( 1, min( 8, absint( $attributes['slidesPerViewDesktop'] ?? 3 ) ) );
		$spv_tablet  = max( 1, min( 8, absint( $attributes['slidesPerViewTablet'] ?? 2 ) ) );
		$spv_mobile  = max( 1, min( 8, absint( $attributes['slidesPerViewMobile'] ?? 1 ) ) );

		$spg_desktop = max( 1, min( 8, absint( $attributes['slidesPerGroupDesktop'] ?? 1 ) ) );
		$spg_tablet  = max( 1, min( 8, absint( $attributes['slidesPerGroupTablet'] ?? 1 ) ) );
		$spg_mobile  = max( 1, min( 8, absint( $attributes['slidesPerGroupMobile'] ?? 1 ) ) );

		// Few-images protection per breakpoint (disable loop & arrows if total <= Slides Per View).
		$can_slide_desktop = $total_items > $spv_desktop;
		$can_slide_tablet  = $total_items > $spv_tablet;
		$can_slide_mobile  = $total_items > $spv_mobile;

		$show_arrows_desktop = ! empty( $attributes['showArrowsDesktop'] ) && $can_slide_desktop;
		$show_arrows_tablet  = ! empty( $attributes['showArrowsTablet'] ) && $can_slide_tablet;
		$show_arrows_mobile  = ! empty( $attributes['showArrowsMobile'] ) && $can_slide_mobile;

		$show_dots_desktop = ! empty( $attributes['showDotsDesktop'] ) && $can_slide_desktop;
		$show_dots_tablet  = ! empty( $attributes['showDotsTablet'] ) && $can_slide_tablet;
		$show_dots_mobile  = ! empty( $attributes['showDotsMobile'] ) && $can_slide_mobile;

		$arrow_pos_desktop = ( isset( $attributes['arrowPositionDesktop'] ) && 'inside' === $attributes['arrowPositionDesktop'] ) ? 'inside' : 'outside';
		$arrow_pos_tablet  = ( isset( $attributes['arrowPositionTablet'] ) && 'outside' === $attributes['arrowPositionTablet'] ) ? 'outside' : 'inside';
		$arrow_pos_mobile  = ( isset( $attributes['arrowPositionMobile'] ) && 'outside' === $attributes['arrowPositionMobile'] ) ? 'outside' : 'inside';

		$arrow_size_desktop = max( 24, min( 72, absint( $attributes['arrowButtonSizeDesktop'] ?? 44 ) ) );
		$arrow_size_tablet  = max( 24, min( 72, absint( $attributes['arrowButtonSizeTablet'] ?? 40 ) ) ) ;
		$arrow_size_mobile  = max( 24, min( 72, absint( $attributes['arrowButtonSizeMobile'] ?? 36 ) ) );

		$arrow_icon_desktop          = max( 12, min( 40, absint( $attributes['arrowIconSizeDesktop'] ?? 20 ) ) );
		$arrow_icon_tablet           = max( 12, min( 40, absint( $attributes['arrowIconSizeTablet'] ?? 18 ) ) );
		$arrow_icon_mobile           = max( 12, min( 40, absint( $attributes['arrowIconSizeMobile'] ?? 16 ) ) );
		$arrow_icon_stroke_width     = max( 0.5, min( 4.0, floatval( $attributes['arrowIconStrokeWidth'] ?? 2 ) ) );
		$arrow_icon_stroke_width_css = number_format( $arrow_icon_stroke_width, 2, '.', '' );

		$arrow_offset_desktop = max( 0, min( 48, absint( $attributes['arrowEdgeOffsetDesktop'] ?? 16 ) ) );
		$arrow_offset_tablet  = max( 0, min( 48, absint( $attributes['arrowEdgeOffsetTablet'] ?? 12 ) ) );
		$arrow_offset_mobile  = max( 0, min( 48, absint( $attributes['arrowEdgeOffsetMobile'] ?? 8 ) ) );

		// Safe inline padding when arrows are active and positioned Outside.
		$stage_pad_desktop = ( $show_arrows_desktop && 'outside' === $arrow_pos_desktop ) ? ( $arrow_size_desktop + $arrow_offset_desktop ) . 'px' : '0px';
		$stage_pad_tablet  = ( $show_arrows_tablet && 'outside' === $arrow_pos_tablet ) ? ( $arrow_size_tablet + $arrow_offset_tablet ) . 'px' : '0px';
		$stage_pad_mobile  = ( $show_arrows_mobile && 'outside' === $arrow_pos_mobile ) ? ( $arrow_size_mobile + $arrow_offset_mobile ) . 'px' : '0px';

		$arrow_css_pos_desktop = ( 'outside' === $arrow_pos_desktop ) ? '0px' : $arrow_offset_desktop . 'px';
		$arrow_css_pos_tablet  = ( 'outside' === $arrow_pos_tablet ) ? '0px' : $arrow_offset_tablet . 'px';
		$arrow_css_pos_mobile  = ( 'outside' === $arrow_pos_mobile ) ? '0px' : $arrow_offset_mobile . 'px';

		$infinite_loop    = ! empty( $attributes['infiniteLoop'] );
		$autoplay         = ! empty( $attributes['autoplay'] );
		$autoplay_delay   = max( 1000, min( 15000, absint( $attributes['autoplayDelay'] ?? 3500 ) ) );
		$transition_speed = max( 100, min( 2000, absint( $attributes['transitionSpeed'] ?? 500 ) ) );
		$pause_on_hover   = ! empty( $attributes['pauseOnHover'] );

		$arrow_icon_color         = elementary_gallery_sanitize_color( $attributes['arrowIconColor'] ?? null, '#111111' );
		$arrow_icon_hover_color   = elementary_gallery_sanitize_color( $attributes['arrowIconHoverColor'] ?? null, '#FFFFFF' );
		$arrow_bg_color           = elementary_gallery_sanitize_color( $attributes['arrowBgColor'] ?? null, '#FFFFFF' );
		$arrow_bg_hover_color     = elementary_gallery_sanitize_color( $attributes['arrowBgHoverColor'] ?? null, '#111111' );
		$arrow_border_color       = elementary_gallery_sanitize_color( $attributes['arrowBorderColor'] ?? null, '#E5E7EB' );
		$arrow_border_hover_color = elementary_gallery_sanitize_color( $attributes['arrowBorderHoverColor'] ?? null, '#111111' );
		$arrow_border_width       = max( 0, min( 6, absint( $attributes['arrowBorderWidth'] ?? 1 ) ) );
		$arrow_border_radius      = max( 0, min( 50, absint( $attributes['arrowBorderRadius'] ?? 50 ) ) );

		$dot_size           = max( 4, min( 20, absint( $attributes['dotSize'] ?? 8 ) ) );
		$dot_spacing        = max( 2, min( 24, absint( $attributes['dotSpacing'] ?? 8 ) ) );
		$dot_top_spacing    = max( 0, min( 48, absint( $attributes['dotTopSpacing'] ?? 16 ) ) );
		$dot_inactive_color = elementary_gallery_sanitize_color( $attributes['dotInactiveColor'] ?? null, '#D1D5DB' );
		$dot_active_color   = elementary_gallery_sanitize_color( $attributes['dotActiveColor'] ?? null, '#111111' );

		$carousel_vars = array(
			'--efc-spv-desktop'              => (string) $spv_desktop,
			'--efc-spv-tablet'               => (string) $spv_tablet,
			'--efc-spv-mobile'               => (string) $spv_mobile,
			'--efc-stage-pad-desktop'        => $stage_pad_desktop,
			'--efc-stage-pad-tablet'         => $stage_pad_tablet,
			'--efc-stage-pad-mobile'         => $stage_pad_mobile,
			'--efc-arrow-pos-desktop'        => $arrow_css_pos_desktop,
			'--efc-arrow-pos-tablet'         => $arrow_css_pos_tablet,
			'--efc-arrow-pos-mobile'         => $arrow_css_pos_mobile,
			'--efc-arrow-size-desktop'       => $arrow_size_desktop . 'px',
			'--efc-arrow-size-tablet'        => $arrow_size_tablet . 'px',
			'--efc-arrow-size-mobile'        => $arrow_size_mobile . 'px',
			'--efc-arrow-icon-desktop'       => $arrow_icon_desktop . 'px',
			'--efc-arrow-icon-tablet'        => $arrow_icon_tablet . 'px',
			'--efc-arrow-icon-mobile'        => $arrow_icon_mobile . 'px',
			'--efc-arrow-stroke-width'       => $arrow_icon_stroke_width_css,
			'--efc-transition-speed'         => $transition_speed . 'ms',
			'--efc-arrow-color'              => $arrow_icon_color,
			'--efc-arrow-hover-color'        => $arrow_icon_hover_color,
			'--efc-arrow-bg'                 => $arrow_bg_color,
			'--efc-arrow-hover-bg'           => $arrow_bg_hover_color,
			'--efc-arrow-border-color'       => $arrow_border_color,
			'--efc-arrow-hover-border-color' => $arrow_border_hover_color,
			'--efc-arrow-border-width'       => $arrow_border_width . 'px',
			'--efc-arrow-radius'             => $arrow_border_radius . '%',
			'--efc-dot-size'                 => $dot_size . 'px',
			'--efc-dot-spacing'              => $dot_spacing . 'px',
			'--efc-dot-top-spacing'          => $dot_top_spacing . 'px',
			'--efc-dot-inactive-color'       => $dot_inactive_color,
			'--efc-dot-active-color'         => $dot_active_color,
		);

		$all_vars     = array_merge( $style_vars, $carousel_vars );
		$inline_style = '';
		foreach ( $all_vars as $prop => $val ) {
			$inline_style .= $prop . ':' . $val . ';';
		}

		if ( ! $show_arrows_desktop ) {
			$classes[] = 'efc-hide-arrows-desktop';
		}
		if ( ! $show_arrows_tablet ) {
			$classes[] = 'efc-hide-arrows-tablet';
		}
		if ( ! $show_arrows_mobile ) {
			$classes[] = 'efc-hide-arrows-mobile';
		}
		if ( ! $show_dots_desktop ) {
			$classes[] = 'efc-hide-dots-desktop';
		}
		if ( ! $show_dots_tablet ) {
			$classes[] = 'efc-hide-dots-tablet';
		}
		if ( ! $show_dots_mobile ) {
			$classes[] = 'efc-hide-dots-mobile';
		}

		$any_arrows_enabled = $show_arrows_desktop || $show_arrows_tablet || $show_arrows_mobile;
		$any_dots_enabled   = $show_dots_desktop || $show_dots_tablet || $show_dots_mobile;

		$frontend_config = array(
			'totalSlides'     => $total_items,
			'shuffleOnInit'   => $shuffle_on_init,
			'infiniteLoop'    => $infinite_loop,
			'autoplay'        => $autoplay,
			'autoplayDelay'   => $autoplay_delay,
			'transitionSpeed' => $transition_speed,
			'pauseOnHover'    => $pause_on_hover,
			'desktop'         => array(
				'slidesPerView'  => $spv_desktop,
				'slidesPerGroup' => $spg_desktop,
				'gap'            => $gap_desktop,
				'showArrows'     => $show_arrows_desktop,
				'showDots'       => $show_dots_desktop,
			),
			'tablet'          => array(
				'slidesPerView'  => $spv_tablet,
				'slidesPerGroup' => $spg_tablet,
				'gap'            => $gap_tablet,
				'showArrows'     => $show_arrows_tablet,
				'showDots'       => $show_dots_tablet,
			),
			'mobile'          => array(
				'slidesPerView'  => $spv_mobile,
				'slidesPerGroup' => $spg_mobile,
				'gap'            => $gap_mobile,
				'showArrows'     => $show_arrows_mobile,
				'showDots'       => $show_dots_mobile,
			),
		);

		$wrapper_attributes = get_block_wrapper_attributes(
			array(
				'class'                => implode( ' ', $classes ),
				'style'                => $inline_style,
				'role'                 => 'region',
				'aria-roledescription' => 'carousel',
				'aria-label'           => __( 'Image carousel gallery', 'elementary-gallery' ),
				'data-efc-config'      => wp_json_encode( $frontend_config ),
			)
		);
		?>
		<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
			<div class="efc-carousel-shell">
				<div class="efc-carousel-stage">
					<div class="efc-carousel-viewport swiper">
						<div class="swiper-wrapper">
							<?php echo implode( '', $item_markups ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</div>
					</div>
					<?php if ( $any_arrows_enabled ) : ?>
						<button type="button" class="efc-arrow efc-arrow--prev" aria-label="<?php echo esc_attr__( 'Previous slide', 'elementary-gallery' ); ?>">
							<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
								<path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="<?php echo esc_attr( $arrow_icon_stroke_width_css ); ?>" stroke-linecap="round" stroke-linejoin="round" />
							</svg>
						</button>
						<button type="button" class="efc-arrow efc-arrow--next" aria-label="<?php echo esc_attr__( 'Next slide', 'elementary-gallery' ); ?>">
							<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
								<path d="M9 6L15 12L9 18" stroke="currentColor" stroke-width="<?php echo esc_attr( $arrow_icon_stroke_width_css ); ?>" stroke-linecap="round" stroke-linejoin="round" />
							</svg>
						</button>
					<?php endif; ?>
				</div>
				<?php if ( $any_dots_enabled ) : ?>
					<div class="efc-pagination"></div>
				<?php endif; ?>
			</div>
		</div>
		<?php
	}
}

elementary_gallery_render_block_template(
	isset( $attributes ) && is_array( $attributes ) ? $attributes : array()
);