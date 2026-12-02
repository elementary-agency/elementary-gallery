<?php
/**
 * Plugin Name:       Elementary Gallery – Carousel, Mosaic & Lightbox for FSE
 * Plugin URI:        https://github.com/elementary-agency/elementary-gallery
 * Description:       Lightweight, FSE-native responsive image carousel, mosaic/grid gallery and lightbox block for Gutenberg.
 * Version:           2.1.0
 * Requires at least: 6.4
 * Requires PHP:      7.4
 * Author:            Elementary Agency
 * Author URI:        https://elementary.com.tr
 * License:           GPL-2.0-or-later
 * Text Domain:       elementary-gallery
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers conditional frontend assets (Swiper for Carousel mode, Lightbox for Gallery mode)
 * and registers the Elementary FSE Carousel dynamic block.
 */
function efc_register_carousel_block(): void {
	$build_dir = __DIR__ . '/build';
	$build_url = plugin_dir_url( __FILE__ ) . 'build';

	$view_asset_path = $build_dir . '/view.asset.php';
	$view_asset      = file_exists( $view_asset_path )
		? require $view_asset_path
		: array(
			'dependencies' => array(),
			'version'      => '2.1.0',
		);

	if ( file_exists( $build_dir . '/view.js' ) ) {
		wp_register_script(
			'efc-carousel-view-script',
			$build_url . '/view.js',
			$view_asset['dependencies'],
			$view_asset['version'],
			true
		);
	}

	if ( file_exists( $build_dir . '/view.css' ) ) {
		wp_register_style(
			'efc-carousel-view-style',
			$build_url . '/view.css',
			array(),
			$view_asset['version']
		);
		wp_style_add_data( 'efc-carousel-view-style', 'rtl', 'replace' );
	}

	$lightbox_asset_path = $build_dir . '/lightbox.asset.php';
	$lightbox_asset      = file_exists( $lightbox_asset_path )
		? require $lightbox_asset_path
		: array(
			'dependencies' => array(),
			'version'      => '2.1.0',
		);

	if ( file_exists( $build_dir . '/lightbox.js' ) ) {
		wp_register_script(
			'efc-lightbox-view-script',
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
add_action( 'init', 'efc_register_carousel_block' );