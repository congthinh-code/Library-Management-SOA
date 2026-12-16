# API Gateway - Circulation HTTP forwarding

## Local configuration

Copy `.env.example` to `.env` in this directory and adjust values if needed.

- `PORT`: Gateway HTTP port (default 3000)
- `CORS_ORIGINS`: comma-separated allowed browser origins
- `CIRCULATION_SERVICE_URL`: Circulation HTTP origin (default `http://localhost:3004`)
- `CIRCULATION_SERVICE_API_PREFIX`: Circulation API prefix (default `/api/v1`)
- `CIRCULATION_SERVICE_TIMEOUT_MS`: upstream timeout (default 10000 ms)

## Routes

The Gateway exposes the same Circulation resources under `/api/v1/circulation` and forwards them to the corresponding HTTP API under `/api/v1` on Circulation Service:

- `/loans`
- `/returns`
- `/renewals`
- `/reservations`
- `/violations`
- `/fines`

All HTTP methods are forwarded. Query strings and JSON request bodies are preserved. The Gateway forwards only selected end-to-end headers (`Authorization`, `Content-Type`, `Accept`, `Idempotency-Key`, `X-Request-Id`). It intentionally does not forward client-supplied identity/role headers such as `x-user-role` and `x-reader-id`.

## Start

From this directory:

```bash
npm ci
npm run build
npm run start:dev
```

Start Circulation Service separately on port 3004. Swagger for Circulation remains at `http://localhost:3004/api/docs`.

## Security follow-up required

This Gateway is a transport proxy; it does not establish user identity. Circulation Service currently has guards that decode JWT payloads without verifying signatures and, in one guard, accept identity/role headers. Those guards must be replaced with signature-verifying JWT authentication and role authorization before exposing protected APIs. Also apply authorization to all reader/staff routes, not only the routes currently guarded. Do not treat this Gateway change as a security fix.
