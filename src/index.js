/**
 * Block registration entry point.
 */
import { registerBlockType } from '@wordpress/blocks';
import metadata from './block.json';
import Edit from './edit';
import './style.scss';
import './editor.scss';

const carouselIcon = (
	<svg
		viewBox="0 0 24 24"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
		focusable="false"
	>
		<rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
		<path d="M2 8v8M22 8v8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
	</svg>
);

registerBlockType( metadata.name, {
	icon: carouselIcon,
	edit: Edit,
	save: () => null,
} );