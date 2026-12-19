# DevOps Documentation

This directory contains the infrastructure and deployment docs for the active repo workflows.

## Contents

- [Architecture Overview](architecture.md) - High-level infrastructure design
- [Kubernetes Deployment](k8s.md) - Kustomize base and overlays, local scripts, and cluster apply flow
- [Service Ports Reference](ports.md) - Port mappings for all services
- [Gateway Configuration](gateway.md) - Gateway service configuration
- [Deployment Workspace Workflow](deployment-workspace-workflow.md) - Recommended generated-workspace workflow using `admin-env-wizard`
- [Deployment Generation](deployment-generation.md) - General model and deployment workflow for generated Compose and Kubernetes output
- [Docker Compose](docker-compose.md) - Local development with Docker Compose
- [Container images on GHCR](ghcr-migration.md) - Where images are published, making packages public, and the `IMAGE_REGISTRY` rollback
- [Manual Docker Stacks](manual-docker-stacks.md) - Repo-level pnpm Docker scripts and the Compose flows behind them
- [ArgoCD](argocd.md) - GitOps deployment with the parameterized Argo application
- [Secrets Management](secrets-management.md) - How real secret values are provided per environment, and the Tailscale OAuth credential rotation required by a past leak

## Quick Reference

### Local Development Stack

Use `docs/devops/docker-compose.md` as the canonical local-workflow guide.

```bash
pnpm run docker:dev
pnpm run docker:dev:bootstrap
pnpm run docker:build
pnpm run watch:build
pnpm run docker:infra:up
pnpm run watch:build:scope -- --projects=gateway
pnpm run docker:dev:ps
pnpm run docker:dev:logs
pnpm run docker:dev:down
```

### Deployment Environments

- **Development**: Docker Compose via `pnpm run docker:dev`
- **Staging**: generated workspace in `dist/admin-env/staging/` when present, otherwise root overlay compatibility path
- **Production**: generated workspace in `dist/admin-env/production/` when present, otherwise root overlay compatibility path

### Recommended Deployment Tooling

Use [`tools/admin-env-wizard`](../../tools/admin-env-wizard/README.md) as the primary deployment-management interface.

Start with:

```bash
cd tools/admin-env-wizard
GOCACHE=/tmp/go-build go run ./cmd/admin-env tui -deployment ../../dist/admin-env/<deployment>/deployment.yaml
```

Then follow [Deployment Workspace Workflow](deployment-workspace-workflow.md).

## Deployment Contract

The current deployment pipeline is inventory-driven:

1. `tools/admin-env-wizard/cmd/deployment-inventory` exports the canonical app inventory.
2. `scripts/validate-deployment-inventory.mjs` verifies that the GitHub Actions build matrix, base Kustomize resources, and overlay image lists match that inventory. It can also validate a generated deployment workspace when `DEPLOYMENT_WORKSPACE_DIR` is set.
3. `scripts/validate-compose-k8s-parity.sh` checks Compose and Kubernetes parity for apps marked deployable to k8s. It can run against either repo-root manifests or a generated deployment workspace.
4. `scripts/update-k8s-overlay-images.mjs` updates overlay `images:` entries with the promoted tag.
5. ArgoCD syncs the environment overlay selected by `k8s/argo-app/application.yaml`.

Generated per-client deployment output is documented separately in `docs/devops/deployment-generation.md`, and the recommended operator flow is in `docs/devops/deployment-workspace-workflow.md`.

## Key Components

- **Gateway**: API gateway using NestJS and routing requests into the service graph
- **Kustomize**: base resources plus staging and production overlays
- **ArgoCD**: GitOps deployment controller
- **PostgreSQL**: primary data store
- **Redis**: cache and session store
- **SeaweedFS**: object storage where required by the stack

## Scripts

Deployment and management scripts are located in `scripts/`.

### Deployment Scripts

| Script                 | Description                                                      |
| ---------------------- | ---------------------------------------------------------------- |
| `deploy-production.sh` | Validate inventory, apply infra, and sync the production overlay |
| `deploy-staging.sh`    | Validate inventory, apply infra, and sync the staging overlay    |
| `apply-terraform.sh`   | Apply Terraform configuration                                    |
| `teardown.sh`          | Tear down Kubernetes resources                                   |

### Docker Workflow Scripts

| Script                     | Description                                                                    |
| -------------------------- | ------------------------------------------------------------------------------ |
| `docker-build-batched.sh`  | Planner-backed batched Compose image builds, default batch size `10`           |
| `docker-start-phased.sh`   | Phased startup plus incremental restart of changed services when a plan exists |
| `docker-plan-services.mjs` | Generates the changed-service manifest used by local Docker flows and CI       |

### Validation Scripts

| Script                              | Description                                                  |
| ----------------------------------- | ------------------------------------------------------------ |
| `validate-compose-k8s-parity.sh`    | Validate Docker Compose ↔ k8s parity for k8s deployable apps |
| `validate-deployment-inventory.mjs` | Validate workflow, base resources, and overlay image lists   |
| `update-k8s-overlay-images.mjs`     | Update overlay image tags from the exported inventory        |

### Usage

```bash
# Production deployment
./scripts/deploy-production.sh

# Staging deployment
./scripts/deploy-staging.sh

# Dashboard-first deployment management
cd tools/admin-env-wizard
GOCACHE=/tmp/go-build go run ./cmd/admin-env tui -deployment ../../dist/admin-env/<deployment>/deployment.yaml

# Validate the deployment contract locally
node scripts/validate-deployment-inventory.mjs
bash scripts/validate-compose-k8s-parity.sh
```

To validate a generated deployment workspace during migration:

```bash
DEPLOYMENT_WORKSPACE_DIR=dist/admin-env/production node scripts/validate-deployment-inventory.mjs
DEPLOYMENT_WORKSPACE_DIR=dist/admin-env/production bash scripts/validate-compose-k8s-parity.sh
```
