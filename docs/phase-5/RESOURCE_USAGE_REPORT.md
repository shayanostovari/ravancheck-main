# Resource Usage Report

## VPS capacity observed

Ubuntu 24.04 host: 1 vCPU, 1.9 GiB RAM, 2 GiB swap, 18 GiB root filesystem. Before installation, 13 GiB was free; after the full deployment, 11 GiB remained free. At the final sample, 1.1 GiB RAM was available and 256 MiB swap was in use.

## Configured service limits

The four service caps total 1,152 MiB RAM and 0.95 CPU:

| Service | Memory cap | CPU cap |
|---|---:|---:|
| PostgreSQL | 384 MiB | 0.35 |
| Django/Gunicorn | 320 MiB | 0.35 |
| TanStack SSR | 384 MiB | 0.20 |
| Nginx | 64 MiB | 0.05 |

PostgreSQL is configured with 20 maximum connections, `shared_buffers=96MB`, and `work_mem=4MB`.

## Live point-in-time sample

Taken after all services reached healthy and the homepage/API probes completed. This is not a load test or startup peak measurement.

| Service | Memory used / cap | CPU sample |
|---|---:|---:|
| Nginx | 4.0 MiB / 64 MiB | 0.00% |
| TanStack SSR | 105.6 MiB / 384 MiB | 0.00% |
| Django/Gunicorn | 65.6 MiB / 320 MiB | 0.04% |
| PostgreSQL | 49.9 MiB / 384 MiB | 1.95% |
| **Total** | **about 225 MiB / 1,152 MiB** | **point-in-time only** |

The host reported 1.1 GiB available memory, 256 MiB swap in use, and 11 GiB disk free at this sample. No capacity under expected concurrency or startup/recovery peak has been measured. Keep real patient data and production traffic out of this staging host until workload and backup readiness are reviewed.
