FROM php:8.3-fpm-alpine

RUN apk add --no-cache icu-libs libzip libcurl oniguruma \
    && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS icu-dev libzip-dev curl-dev oniguruma-dev \
    && docker-php-ext-install -j"$(nproc)" intl mbstring mysqli curl opcache zip \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps

RUN printf 'upload_max_filesize=5M\npost_max_size=6M\nmax_file_uploads=10\nmemory_limit=256M\nmax_execution_time=60\nrealpath_cache_size=4096K\nrealpath_cache_ttl=600\n' > /usr/local/etc/php/conf.d/arena-runtime.ini \
    && printf 'opcache.enable=1\nopcache.enable_cli=0\nopcache.memory_consumption=128\nopcache.interned_strings_buffer=16\nopcache.max_accelerated_files=20000\nopcache.validate_timestamps=0\n' > /usr/local/etc/php/conf.d/arena-opcache.ini \
    && sed -i 's/^pm.max_children = .*/pm.max_children = 8/' /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^pm.start_servers = .*/pm.start_servers = 2/' /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^pm.min_spare_servers = .*/pm.min_spare_servers = 2/' /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^pm.max_spare_servers = .*/pm.max_spare_servers = 4/' /usr/local/etc/php-fpm.d/www.conf \
    && printf '\npm.max_requests = 500\n' >> /usr/local/etc/php-fpm.d/www.conf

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
