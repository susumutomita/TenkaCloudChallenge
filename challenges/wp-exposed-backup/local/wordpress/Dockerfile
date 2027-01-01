# syntax=docker/dockerfile:1
#
# Real, current WordPress for TenkaCloud local play. This is NOT a vulnerable old
# build — it is the official current image. The teaching scenario is operational
# neglect (a DB backup left in the public web root), added by the wrapper
# entrypoint below. The compose file binds it to 127.0.0.1 only.
FROM wordpress:php8.3-apache@sha256:d42f63cb89ad0eab272c4b393164e63830d0df270009907919f7dcce52b1a20b

# The wrapper writes the neglected backup file (and a robots.txt that "hides" it)
# into the docroot, then hands off to the stock WordPress entrypoint. Running it
# first guarantees the challenge surface exists the instant Apache serves.
COPY seed-and-start.sh /usr/local/bin/seed-and-start.sh
# Fresh WordPress volumes inherit this fixed bundle; existing wp_data is separate.
RUN chmod +x /usr/local/bin/seed-and-start.sh \
 && cp /etc/ssl/certs/ca-certificates.crt /usr/src/wordpress/wp-includes/certificates/ca-bundle.crt

COPY zz-leftovers.conf /etc/apache2/conf-enabled/zz-leftovers.conf

# Apache and the initializer share the wp_data owner.
RUN sed -i 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
 && sed -i 's/\*:80>/*:8080>/' /etc/apache2/sites-available/000-default.conf \
 && mkdir -p /var/run/apache2 /var/lock/apache2 \
 && chown www-data:www-data /var/www/html /var/run/apache2 /var/lock/apache2
USER 33:33
EXPOSE 8080

ENTRYPOINT ["seed-and-start.sh"]
CMD ["apache2-foreground"]
