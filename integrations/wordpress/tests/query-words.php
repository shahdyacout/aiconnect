<?php
/**
 * Checks the words a search reads from a query: a two character Chinese, Katakana or Korean word is kept,
 * and a two character Hiragana one is not.
 *
 * Run from the repository root: php integrations/wordpress/tests/query-words.php
 */

define( 'ABSPATH', __DIR__ . '/' );

require_once __DIR__ . '/../aiconnect/includes/class-aiconnect-mcp.php';

$query_words = new ReflectionMethod( AIConnect_Mcp::class, 'query_words' );
$query_words->setAccessible( true );

$cases = array(
	'keeps two character Han, Katakana and Hangul words' => array( '東京 パン 서울', array( '東京', 'パン', '서울' ) ),
	'drops two character Hiragana words'                => array( 'です から', array() ),
);

$failures = 0;
foreach ( $cases as $name => $case ) {
	$actual = $query_words->invoke( null, $case[0] );
	$ok     = $actual === $case[1];
	printf( "%s %s\n", $ok ? 'ok  ' : 'FAIL', $name );
	if ( ! $ok ) {
		++$failures;
		printf(
			"     expected %s, got %s\n",
			json_encode( $case[1], JSON_UNESCAPED_UNICODE ),
			json_encode( $actual, JSON_UNESCAPED_UNICODE )
		);
	}
}

exit( $failures > 0 ? 1 : 0 );
