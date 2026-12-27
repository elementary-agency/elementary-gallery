<?php
/**
 * Plugin Name:       Elementary Gallery – Carousel, Mosaic & Lightbox for FSE
 * Plugin URI:        https://github.com/elementary-agency/elementary-gallery
 * Description:       [Discontinued — Moved to Elementary Blocks] Lightweight, FSE-native responsive image carousel, mosaic/grid gallery and lightbox block for Gutenberg.
 * Version:           2.2.5
 * Requires at least: 6.4
 * Requires PHP:      7.4
 * Author:            Elementary Agency
 * Author URI:        https://elementary.com.tr
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       elementary-gallery
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'ELEMENTARY_GALLERY_VERSION', '2.2.5' );

/**
 * Registers conditional frontend assets (Swiper for Carousel mode, Lightbox when enabled)
 * and registers the Elementary Gallery dynamic block.
 */
function elementary_gallery_register_block(): void {
	$build_dir = __DIR__ . '/build';
	$build_url = plugin_dir_url( __FILE__ ) . 'build';

	$view_asset_path = $build_dir . '/view.asset.php';
	$view_asset      = file_exists( $view_asset_path )
		? require $view_asset_path
		: array(
			'dependencies' => array(),
			'version'      => ELEMENTARY_GALLERY_VERSION,
		);

	if ( file_exists( $build_dir . '/view.js' ) ) {
		wp_register_script(
			'elementary-gallery-view-script',
			$build_url . '/view.js',
			$view_asset['dependencies'],
			$view_asset['version'],
			true
		);
	}

	if ( file_exists( $build_dir . '/view.css' ) ) {
		wp_register_style(
			'elementary-gallery-view-style',
			$build_url . '/view.css',
			array(),
			$view_asset['version']
		);
		wp_style_add_data( 'elementary-gallery-view-style', 'rtl', 'replace' );
	}

	$lightbox_asset_path = $build_dir . '/lightbox.asset.php';
	$lightbox_asset      = file_exists( $lightbox_asset_path )
		? require $lightbox_asset_path
		: array(
			'dependencies' => array(),
			'version'      => ELEMENTARY_GALLERY_VERSION,
		);

	if ( file_exists( $build_dir . '/lightbox.js' ) ) {
		wp_register_script(
			'elementary-gallery-lightbox-script',
			$build_url . '/lightbox.js',
			$lightbox_asset['dependencies'],
			$lightbox_asset['version'],
			true
		);
	}

	if ( file_exists( $build_dir . '/block.json' ) ) {
		register_block_type( $build_dir );
	}
}
add_action( 'init', 'elementary_gallery_register_block' );

/**
 * Displays a deprecation notice on the Plugins screen directing administrators to Elementary Blocks.
 */
if ( ! function_exists( 'elementary_gallery_deprecation_admin_notice' ) ) {
	function elementary_gallery_deprecation_admin_notice() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || 'plugins' !== $screen->id || ! current_user_can( 'install_plugins' ) ) {
			return;
		}

		$install_url = admin_url( 'plugin-install.php?s=Elementary+Blocks&tab=search&type=term' );
		?>
		<div class="notice notice-warning is-dismissible">
			<p>
				<strong><?php echo esc_html( 'Elementary Gallery' ); ?>:</strong>
				<?php echo esc_html__( 'Standalone development of this plugin has ended and continues as Elementary Blocks.', 'elementary-gallery' ); ?>
				<a href="<?php echo esc_url( $install_url ); ?>"><?php echo esc_html__( 'Install Elementary Blocks', 'elementary-gallery' ); ?></a>
				|
				<a href="<?php echo esc_url( 'https://wordpress.org/plugins/elementary-blocks/' ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html__( 'WordPress.org', 'elementary-gallery' ); ?></a>
				|
				<a href="<?php echo esc_url( 'https://github.com/elementary-agency/elementary-blocks' ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html__( 'GitHub', 'elementary-gallery' ); ?></a>
			</p>
		</div>
		<?php
	}
}
add_action( 'admin_notices', 'elementary_gallery_deprecation_admin_notice' );
