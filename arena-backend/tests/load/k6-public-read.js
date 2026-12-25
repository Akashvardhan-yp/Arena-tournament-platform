import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = (__ENV.BASE_URL || '').replace(/\/$/, '');
const confirmation = __ENV.STAGING_CONFIRMATION || '';
const targetVus = Math.max(1, Number.parseInt(__ENV.TARGET_VUS || '50', 10));

if (!baseUrl || confirmation !== 'YES') {
  throw new Error('Set BASE_URL to a staging API and STAGING_CONFIRMATION=YES. This test must not be aimed at production.');
}
if (/arenaleague\.in/i.test(baseUrl)) {
  throw new Error('Refusing to load-test the production Arena League domain. Use a separate staging hostname.');
}

export const options = {
  stages: [
    { duration: '30s', target: Math.max(1, Math.floor(targetVus * 0.25)) },
    { duration: '1m', target: Math.max(1, Math.floor(targetVus * 0.5)) },
    { duration: '1m', target: targetVus },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
  },
};

const paths = [
  '/health',
  '/site',
  '/games',
  '/tournaments',
  '/leaderboard/prizes?scope=today',
];

export default function () {
  const path = paths[(__VU + __ITER) % paths.length];
  const response = http.get(baseUrl + path, {
    tags: { endpoint: path.split('?')[0] },
    timeout: '8s',
  });
  check(response, {
    'API returned HTTP 200': (r) => r.status === 200,
    'response is JSON': (r) => (r.headers['Content-Type'] || '').includes('application/json'),
  });
  sleep(1);
}
