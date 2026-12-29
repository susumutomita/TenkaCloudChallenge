<?php
/**
 * Plugin Name: Legacy Contact Form
 * Description: A simple contact form.
 * Version: 2.1.3
 * Author: oldvendor
 */

defined( 'ABSPATH' ) || exit;

// Like many plugins, it loads its style sheet on every page. That line of the page source is how a
// visitor learns that the plugin exists.
add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'legacy-contact-form', plugins_url( 'style.css', __FILE__ ), array(), '2.1.3' );
} );

// The form takes nothing, so the site needs no mail server and keeps no message.
add_shortcode( 'legacy_contact_form', function () {
	return '<form class="legacy-contact-form"><fieldset disabled>'
		. '<label>お名前<input type="text"></label>'
		. '<label>ご相談の内容<textarea rows="4"></textarea></label>'
		. '<button type="button">送信</button>'
		. '</fieldset><p>ただいまフォームの受付を停止しています。</p></form>';
} );
