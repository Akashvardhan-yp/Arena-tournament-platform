# Arena League API — production deployment

The React/Capacitor app and the public website can remain on their current hosting. This stack adds only the PHP API, private MySQL database and HTTPS reverse proxy on a small Ubuntu VPS.

## Recommended low-cost shape

- One Ubuntu 24.04 VPS for CodeIgniter 4, Nginx, Caddy and MySQL 8.4.
- MySQL is reachable only inside the private Docker network; port 3306 is not published to the internet.
- Caddy obtains and renews the HTTPS certificate for `api.arenaleague.in`.
- Existing website hosting and the apex/www DNS records are not changed.
- A Cloudflare free DNS/CDN layer can be used in front of the existing website; it is optional for the API.

A small VPS is a starting point, not a high-availability design. When traffic grows, move MySQL to a managed database and add a second API instance. Do not put money balances into production until backups, restoration, monitoring and access controls have been rehearsed.

## Example low-cost VPS budget

One current India-based option is [VirtualCloud KVM VPS](https://virtualcloud.in/vps-servers.html), which advertises monthly billing every 30 days and a 7-day VPS money-back period:

- **Lowest-cost starting size:** 2 vCPU, 4 GB RAM, 40 GB NVMe and 5 TB transfer at ₹674 + 18% GST (about ₹795 per 30 days). The provider labels this tier for side projects, so use it only for an early low-traffic rollout after load testing.
- **More suitable app tier:** 4 vCPU, 8 GB RAM, 80 GB NVMe and 5 TB transfer at ₹1,348 + GST (about ₹1,591 per 30 days). This is the safer starting size for PHP, MySQL and background work on one server.

The provider lists optional nightly backups at ₹18 per 10 GB/month, with the newest three kept. Keep separate encrypted off-server copies as well; a same-provider backup alone is not a complete disaster-recovery plan. Prices and plan availability can change, so confirm the checkout total before paying.

No hosting account or purchase has been made. The API deployment still needs an active server, its assigned IP and a DNS record; the existing website's apex and `www` records must remain unchanged.

## One-time server setup

Use a current Ubuntu 24.04 VPS with at least 2 GB RAM; 4 GB is preferred because MySQL and PHP will share the machine. Do not use a sleeping/free container service for a public tournament backend.

1. Create the VPS with the host you choose and note its public IPv4 address.
2. In your DNS provider, add only an `A` record for `api.arenaleague.in` pointing to that address. Leave the existing `arenaleague.in` and `www` records unchanged.
3. Connect to the server over SSH and install Docker Engine and the Docker Compose plugin.
4. Clone this repository and branch:

```sh
sudo mkdir -p /opt/arena-league
sudo chown "$USER":"$USER" /opt/arena-league
git clone --branch migration/codeigniter4-mysql-foundation --depth 1 https://github.com/Akashvardhan-yp/Arena-tournament-platform.git /opt/arena-league
cd /opt/arena-league/arena-backend
```

5. Create a private runtime configuration:

```sh
cp .env.example .env
chmod 600 .env
```

Edit `.env` on the server only. Never commit it or paste secrets into chat. At minimum set:
- `CI_ENVIRONMENT = production`
- `app.baseURL = 'https://api.arenaleague.in/'`
- `database.default.hostname = mysql`
- `database.default.database = arena_league`
- `database.default.username = arena_app`
- `database.default.password` to a long random database password
- `MYSQL_DATABASE=arena_league`, `MYSQL_USER=arena_app`, `MYSQL_PASSWORD` and a separate `MYSQL_ROOT_PASSWORD`
- `ARENA_API_BASE_URL=https://api.arenaleague.in`
- `ARENA_WEB_BASE_URL=https://arenaleague.in`
- `ARENA_OWNER_EMAIL` to the owner account email you will verify
- `ARENA_CREDENTIAL_ENCRYPTION_KEY` to a random secret; keep a secure backup of it
- `ARENA_LIVE_MONEY_ENABLED=false`

Configure working SMTP details before expecting email verification or password-reset emails to arrive. Keep Google OAuth IDs and payment credentials server-side only. Do not enable live deposits or paid entry just because the containers start.

6. Start the stack and apply the database schema:

```sh
docker compose --env-file .env -f docker-compose.production.yml up -d --build
docker compose --env-file .env -f docker-compose.production.yml exec -T api php spark migrate --all
```

7. Confirm the public API health endpoint:

```sh
curl -fsS https://api.arenaleague.in/api/v1/health
```

The DNS record must resolve to this VPS and ports 80 and 443 must be reachable for Caddy to issue TLS certificates. Keep port 3306 closed at the firewall and do not publish the MySQL container port.

## Updates and rollback

Pull the reviewed migration branch, rebuild the API image, and run new migrations only after a database backup. Keep the previous image available until the API health check and smoke tests pass. Never run an automatic destructive schema rollback on a live database.

## Database backups

Run `sh ./scripts/backup-database.sh` from this folder to create a permission-restricted compressed SQL backup. Schedule it daily with the server's cron service, copy backups to a separate encrypted off-site location, and rehearse restoring one before launch. A backup stored only on the same VPS does not protect against server or disk loss.

## Not yet production-approved

- The deployment files are not a deployment; no VPS, DNS record or production database has been provisioned from this repository.
- SMTP and Google OAuth require your real provider settings.
- ZapUPI has not passed merchant sandbox/live verification. The adapter is not permission to accept payments.
- Keep `ARENA_LIVE_MONEY_ENABLED=false` until qualified Indian counsel and the payment provider have confirmed the exact Arena League contest and money flow can lawfully be offered.
- Importing old Firebase accounts needs a tested account-linking/password-reset plan. Firebase password hashes must not be copied into the new database.
- Use a signed Android release with the permanent keystore that will be used for later updates. A debug-signed build is only for testing.
