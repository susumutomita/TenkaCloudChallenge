#!/bin/bash
#
# Plant the previous operator's "operational neglect" into the docroot, then start
# WordPress normally. This is a multi-checkpoint problem (TenkaCloud#2252): the
# previous operator left FOUR independent leftovers in the public web root during
# the migration, each a different, very common misconfiguration:
#
#   public-backup   a database dump in a public folder            (/wp-content/backups/db-backup.sql)
#   exposed-config  an editor backup of wp-config served as text  (/wp-config.php.bak)
#   debug-log       WP_DEBUG_LOG left on in production             (/wp-content/debug.log)
#   dir-listing     Apache directory listing left on for a folder (/internal/)
#
# Each leftover carries its own audit passphrase (the flag), derived from the
# per-deploy random FLAG_SEED so nothing secret is committed and every deploy is
# unique. The verify container derives the same values to judge each checkpoint.
# The compose file binds everything to 127.0.0.1 only.
set -e

case "${FLAG_SEED:-}" in
  local-dev-seed|*[[:space:]]*) echo "Invalid FLAG_SEED" >&2; exit 1 ;;
  ?*) ;;
  *) echo "FLAG_SEED is required" >&2; exit 1 ;;
esac

# Same derivation the verify container uses: TC{<prefix>_<sha256("flag:<id>:<seed>")[:20]>}.
# The checkpoint id is mixed in so each leftover has a distinct, unpredictable flag.
flag_for() {
  hash="$(printf '%s' "flag:${1}:${FLAG_SEED}" | sha256sum | cut -c1-20)"
  printf 'TC{%s_%s}' "${2}" "${hash}"
}
FLAG_PUBLIC_BACKUP="$(flag_for public-backup wpbackup)"
FLAG_EXPOSED_CONFIG="$(flag_for exposed-config wpconfig)"
FLAG_DEBUG_LOG="$(flag_for debug-log wpdebug)"
FLAG_DIR_LISTING="$(flag_for dir-listing wpindex)"

DOCROOT="/var/www/html"
mkdir -p "${DOCROOT}/wp-content/backups" "${DOCROOT}/internal"

# A robots.txt that tries to "hide" the leftover folders — which, of course, only
# advertises exactly where to look. robots.txt is not access control.
cat > "${DOCROOT}/robots.txt" <<'ROBOTS'
User-agent: *
Disallow: /wp-admin/
Disallow: /wp-content/backups/
Disallow: /internal/
ROBOTS

# The four leftovers lead to each other, in the words of the previous operator:
# robots.txt -> /internal/handover.txt -> db-backup.sql -> wp-config.php.bak -> debug.log.
# Every note is in Japanese and in English. Write no backticks: these heredocs expand variables.

# --- checkpoint: dir-listing --------------------------------------------------
cat > "${DOCROOT}/internal/handover.txt" <<HANDOVER
引き継ぎメモ (社内用。公開しないこと)

1. このフォルダは、引っ越しが終わったら消す。
2. データベースの写しを取った。robots.txt に書いた backups フォルダに置いてある。
   名前は db-backup.sql。これも、あとで消す。

合言葉: ${FLAG_DIR_LISTING}


Handover notes (for the company only, do not publish)

1. Delete this folder when the move is over.
2. I made a copy of the database. It is in the folder "backups" that robots.txt names.
   It is called db-backup.sql. Delete it later, too.

Passphrase: ${FLAG_DIR_LISTING}
HANDOVER

# --- checkpoint: public-backup ------------------------------------------------
cat > "${DOCROOT}/wp-content/backups/db-backup.sql" <<SQL
-- Aoi Corp: データベースの写し。サイトの引っ越しのために取った。公開する前に消すこと。
-- Aoi Corp: copy of the database, made for the move of the site. Delete it before the site goes public.

INSERT INTO wp_users VALUES
  (1, 'admin', '\$P\$Bf7Hs9kExampleHashNotRealDoNotUse01', 'admin@aoi-corp.example', 'Administrator');

INSERT INTO wp_options VALUES
  (1, 'siteurl', 'http://www.aoi-corp.example'),
  (2, 'blogname', 'Aoi Corp');

INSERT INTO maintenance_notes VALUES
  (1, '合言葉 / passphrase: ${FLAG_PUBLIC_BACKUP}'),
  (2, 'サイトのいちばん上にある wp-config.php を書き換える前に、同じ場所に控えを取った。名前の最後に .bak を付けただけ。あとで消す。'),
  (3, 'Before I changed wp-config.php at the top of the site, I made a copy in the same place. I only added .bak to the end of its name. Delete it later.');
SQL

# --- checkpoint: exposed-config -----------------------------------------------
# PHP runs only .php files, so Apache serves this copy as text.
cat > "${DOCROOT}/wp-config.php.bak" <<CONFIG
<?php
// 書き換える前の控え。あとで消す。
// Copy from before my changes. Delete it later.

define( 'DB_NAME', 'wordpress' );
define( 'DB_USER', 'wordpress' );
define( 'DB_PASSWORD', 'wordpress' );
define( 'DB_HOST', 'db:3306' );

// 合言葉 / passphrase: ${FLAG_EXPOSED_CONFIG}

// 引っ越し中の不具合を調べるため、記録を付けた。wp-content フォルダの debug.log にたまる。
// 公開する前に false に戻すこと。
// I switched the log on to look into a fault during the move. It collects in debug.log in the folder wp-content.
// Set this back to false before the site goes public.
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', true );

\$table_prefix = 'wp_';
CONFIG

# --- checkpoint: debug-log ----------------------------------------------------
cat > "${DOCROOT}/wp-content/debug.log" <<LOG
[02-Jul-2026 09:15:22 UTC] PHP Notice:  Function _load_textdomain_just_in_time was called incorrectly.
[02-Jul-2026 09:15:23 UTC] PHP Warning:  Undefined array key "preview" in /var/www/html/wp-includes/query.php
[02-Jul-2026 09:16:01 UTC] [ops] 記録がまだ付いている。公開する前に止めること。合言葉: ${FLAG_DEBUG_LOG}
[02-Jul-2026 09:16:02 UTC] [ops] The log is still on. Switch it off before the site goes public. Passphrase: ${FLAG_DEBUG_LOG}
[02-Jul-2026 09:18:44 UTC] PHP Notice:  wp_enqueue_script was called incorrectly.
LOG

# Directory listing is on for /internal only, as on a host that somebody set up wrongly. The
# leftovers are sent as UTF-8 text: otherwise a browser downloads two of them and garbles the Japanese.
cat > /etc/apache2/conf-enabled/zz-leftovers.conf <<'CONF'
<Directory /var/www/html/internal>
    Options +Indexes
    AllowOverride None
    Require all granted
</Directory>
<FilesMatch "^(handover\.txt|db-backup\.sql|wp-config\.php\.bak|debug\.log)$">
    ForceType "text/plain; charset=utf-8"
</FilesMatch>
CONF

chmod -R a+rX "${DOCROOT}/wp-content/backups" "${DOCROOT}/internal"
chmod a+r "${DOCROOT}/robots.txt" "${DOCROOT}/wp-config.php.bak" "${DOCROOT}/wp-content/debug.log"

# Hand off to the stock WordPress entrypoint (copies core, writes wp-config, then
# runs the passed command, e.g. apache2-foreground).
unset FLAG_SEED
exec docker-entrypoint.sh "$@"
