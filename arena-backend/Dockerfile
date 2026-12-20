FROM php:8.3-fpm-alpine

RUN apk add --no-cache icu-libs libzip libcurl oniguruma \
    && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS icu-dev libzip-dev curl-dev oniguruma-dev \
    && docker-php-ext-install -j"$(nproc)" intl mbstring mysqli curl opcache zip \
    && apk del .build-deps

RUN printf 'upload_max_filesize=5M\npost_max_size=6M\nmax_file_uploads=10\n' > /usr/local/etc/php/conf.d/arena-uploads.ini

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/arena

COPY . .
RUN composer install --no-dev --no-interaction --prefer-dist --no-progress --optimize-autoloader

RUN mkdir -p writable/cache writable/logs writable/session writable/uploads \
    && chown -R www-data:www-data writable \
    && chmod -R u+rwX,g+rwX writable

ENV CI_ENVIRONMENT=production

EXPOSE 9000

CMD ["php-fpm", "-F"]
