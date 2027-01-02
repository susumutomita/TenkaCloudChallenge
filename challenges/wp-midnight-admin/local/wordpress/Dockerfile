# syntax=docker/dockerfile:1
#
# Real, current WordPress for TenkaCloud local play. This is NOT a vulnerable old
# build — it is the official current image. The teaching scenario is an incident
# response: an administrator account nobody added appeared overnight, and the
# player investigates WHO, HOW, and WHAT they left behind — all from outside, no
# login and no exploit. The wrapper entrypoint below plants the externally
# observable signals (a served access log and an abandoned plugin readme) before
# Apache starts. The compose file binds it to 127.0.0.1 only.
FROM wordpress:php8.3-apache@sha256:d42f63cb89ad0eab272c4b393164e63830d0df270009907919f7dcce52b1a20b

# The wrapper plants the file-based signals (access log, orphan plugin readme) and
# enables the standard WordPress rewrite so the REST API answers at /wp-json/...,
# then hands off to the stock WordPress entrypoint. Running it first guarantees the
# investigation surface exists the instant Apache serves.
RUN --mount=type=bind,target=/src --mount=type=bind,from=volume_setup,target=/setup \
    install -o 0 -g 33 -m 0550 /src/seed-and-start.sh /setup/install-files.sh /usr/local/bin/ \
    && install -d -o 0 -g 33 -m 0550 /usr/src/legacy-contact-form \
    && install -o 0 -g 33 -m 0440 /src/legacy-contact-form/* /usr/src/legacy-contact-form/ \
    && cp /etc/ssl/certs/ca-certificates.crt /usr/src/wordpress/wp-includes/certificates/ca-bundle.crt \
    && install -o 0 -g 33 -m 0440 /src/zz-wp-rewrite.conf /etc/apache2/conf-available/zz-wp-rewrite.conf \
    && a2enmod rewrite && a2enconf zz-wp-rewrite \
    && sed -i 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
    && sed -i 's/\*:80>/*:8080>/' /etc/apache2/sites-available/000-default.conf \
    && mkdir -p /var/run/apache2 /var/lock/apache2 \
    && chown www-data:www-data /var/www/html /var/run/apache2 /var/lock/apache2

USER 33:33
EXPOSE 8080

ENTRYPOINT ["seed-and-start.sh"]
CMD ["apache2-foreground"]
